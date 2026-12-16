'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { generatePosterAndSprite } from '@/lib/client-media';
import { UPLOAD_CATEGORIES } from '@/lib/format';
import { createClient } from '@/lib/supabase/client';
import { formatTimecode, parseChaptersFromDescription } from '@/lib/timecodes';

interface VideoMeta {
  durationSec: number;
  width: number;
  height: number;
}

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export default function UploadPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(UPLOAD_CATEGORIES[0]);
  const [tags, setTags] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [phase, setPhase] = useState<
    'idle' | 'preparing' | 'uploading' | 'saving' | 'ready' | 'failed'
  >('idle');
  const [progressPct, setProgressPct] = useState(0);
  const [createdVideoId, setCreatedVideoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const videoUrlRef = useRef<string | null>(null);
  const thumbUrlRef = useRef<string | null>(null);

  const parsedChapters = useMemo(
    () => parseChaptersFromDescription(description),
    [description]
  );

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (thumbUrlRef.current) URL.revokeObjectURL(thumbUrlRef.current);
    };
  }, []);

  function setThumbWithPreview(file: File | null) {
    if (thumbUrlRef.current) {
      URL.revokeObjectURL(thumbUrlRef.current);
      thumbUrlRef.current = null;
    }
    setThumbFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      thumbUrlRef.current = url;
      setThumbPreviewUrl(url);
    } else {
      setThumbPreviewUrl(null);
    }
  }

  function clearSelectedVideo() {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setVideoMeta(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function onSelectVideo(file: File | null) {
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setErrorMsg(
        `Размер файла ${(file.size / (1024 * 1024)).toFixed(1)} МБ превышает бесплатный лимит облачного хранилища (50 МБ). Сожмите ролик перед загрузкой.`
      );
      return;
    }
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setVideoFile(file);
    setVideoPreviewUrl(url);
    setVideoMeta(null);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    setErrorMsg(null);
  }

  function captureFrameAsPoster() {
    const el = previewVideoRef.current;
    if (!el || el.videoWidth === 0 || el.videoHeight === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const posterFile = new File([blob], 'poster.jpg', { type: 'image/jpeg' });
        setThumbWithPreview(posterFile);
      },
      'image/jpeg',
      0.92
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!videoFile) {
      setErrorMsg('Сначала выберите видеофайл');
      return;
    }

    setErrorMsg(null);
    setPhase('preparing');
    setProgressPct(15);

    try {
      const assets = await generatePosterAndSprite(videoFile, {
        skipPoster: Boolean(thumbFile),
      });
      setProgressPct(40);
      setPhase('uploading');

      const supabase = createClient();
      const videoId = `vid_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const baseFolder = `videos/${user.id}/${videoId}`;

      const rawExt = videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
      const safeExt = ['mp4', 'webm', 'mov', 'm4v'].includes(rawExt) ? rawExt : 'mp4';
      const videoKey = `${baseFolder}/source.${safeExt}`;

      const { error: vidUploadErr } = await supabase.storage
        .from('media')
        .upload(videoKey, videoFile, {
          contentType: videoFile.type || 'video/mp4',
          upsert: true,
        });
      if (vidUploadErr) throw new Error(vidUploadErr.message);
      setProgressPct(75);

      const posterUploadBody: Blob = thumbFile ?? assets.posterBlob;
      const thumbExt = thumbFile
        ? thumbFile.name.split('.').pop()?.toLowerCase() || 'jpg'
        : 'jpg';
      const posterKey = `${baseFolder}/poster.${thumbExt}`;

      const { error: posterErr } = await supabase.storage
        .from('media')
        .upload(posterKey, posterUploadBody, {
          contentType: thumbFile?.type || 'image/jpeg',
          upsert: true,
        });
      if (posterErr) throw new Error(posterErr.message);
      setProgressPct(88);

      const spriteKey = `${baseFolder}/sprite.jpg`;
      const { error: spriteErr } = await supabase.storage
        .from('media')
        .upload(spriteKey, assets.spriteBlob, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (spriteErr) throw new Error(spriteErr.message);

      const videoUrl = supabase.storage.from('media').getPublicUrl(videoKey).data.publicUrl;
      const thumbnailUrl = supabase.storage.from('media').getPublicUrl(posterKey).data.publicUrl;
      const spriteUrl = supabase.storage.from('media').getPublicUrl(spriteKey).data.publicUrl;

      setPhase('saving');
      setProgressPct(95);

      const parsedTags = tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const res = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: videoId,
          title: title.trim(),
          description,
          category,
          tags: parsedTags,
          durationSec: assets.durationSec,
          width: assets.width,
          height: assets.height,
          videoUrl,
          thumbnailUrl,
          spriteUrl,
          spriteCols: assets.spriteCols,
          spriteRows: assets.spriteRows,
          spriteIntervalSec: assets.spriteIntervalSec,
          spriteThumbW: assets.spriteThumbW,
          spriteThumbH: assets.spriteThumbH,
          spriteFrameCount: assets.spriteFrameCount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Не удалось сохранить публикацию');
      }

      setCreatedVideoId(data.id);
      setProgressPct(100);
      setPhase('ready');
    } catch (err) {
      setPhase('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка загрузки видео');
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center">
        <UploadCloud className="mx-auto mb-3 h-10 w-10 text-[#ff3358]" />
        <h1 className="text-xl font-bold text-white">Загрузка видео на ImeTube</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Войдите через Google или создайте канал, чтобы загрузить видео, настроить обложку и главы по таймкодам.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
        >
          Войти и загрузить
        </button>
      </div>
    );
  }

  const isBusy = phase === 'preparing' || phase === 'uploading' || phase === 'saving';

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Загрузить видео</h1>
        <p className="mt-1 text-sm text-[#9aa3b2]">
          Прямая загрузка в облако (до 50 МБ), автоматическое создание обложки, спрайтов перемотки и глав из описания.
        </p>
      </div>

      {isBusy || phase === 'ready' ? (
        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] lg:items-center">
            {videoPreviewUrl && (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
                <video
                  src={videoPreviewUrl}
                  poster={thumbPreviewUrl ?? undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full object-contain"
                />
              </div>
            )}

            <div>
              <div className="flex items-center gap-4">
                {phase === 'ready' ? (
                  <CheckCircle2 className="h-9 w-9 shrink-0 text-emerald-400" />
                ) : (
                  <Loader2 className="h-9 w-9 shrink-0 animate-spin text-[#ff3358]" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-white">
                    {phase === 'preparing' && 'Готовим обложку и спрайты перемотки...'}
                    {phase === 'uploading' && 'Загружаем видео в облачное хранилище...'}
                    {phase === 'saving' && 'Публикуем ролик...'}
                    {phase === 'ready' && 'Видео опубликовано и готово к просмотру!'}
                  </h2>
                  <p className="mt-1 truncate text-xs text-[#9aa3b2]">{title}</p>
                </div>
              </div>

              <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-[#0b0c10]">
                <div
                  className={`h-full transition-all duration-300 ${
                    phase === 'ready' ? 'bg-emerald-500' : 'bg-[#ff3358]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                {createdVideoId && (
                  <Link
                    href={`/watch/${createdVideoId}`}
                    className="rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
                  >
                    Открыть страницу видео
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPhase('idle');
                    clearSelectedVideo();
                    setThumbWithPreview(null);
                    setTitle('');
                    setDescription('');
                    setCreatedVideoId(null);
                  }}
                  className="rounded-xl bg-[#1b1f2a] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#242938]"
                >
                  Загрузить ещё одно
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-5 rounded-3xl border border-white/[0.08] bg-[#13161d] p-6">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
              className="hidden"
              onChange={(e) => onSelectVideo(e.target.files?.[0] ?? null)}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0] ?? null;
                onSelectVideo(f);
              }}
              className={`rounded-2xl border-2 transition ${
                videoFile && videoPreviewUrl
                  ? dragOver
                    ? 'border-[#ff3358] bg-[#ff3358]/5 p-3'
                    : 'border-white/10 bg-[#0b0c10] p-3'
                  : dragOver
                    ? 'border-dashed border-[#ff3358] bg-[#ff3358]/10 p-8'
                    : 'border-dashed border-white/15 bg-[#0b0c10]/60 p-8 hover:border-white/30'
              }`}
            >
              {videoFile && videoPreviewUrl ? (
                <div>
                  <div className="overflow-hidden rounded-xl bg-black">
                    <video
                      ref={previewVideoRef}
                      src={videoPreviewUrl}
                      poster={thumbPreviewUrl ?? undefined}
                      controls
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        const el = e.currentTarget;
                        setVideoMeta({
                          durationSec: Number.isFinite(el.duration) ? el.duration : 0,
                          width: el.videoWidth || 0,
                          height: el.videoHeight || 0,
                        });
                      }}
                      className="aspect-video w-full object-contain"
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {videoFile.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#9aa3b2]">
                        {(videoFile.size / (1024 * 1024)).toFixed(2)} МБ
                        {videoMeta && videoMeta.width > 0
                          ? ` • ${videoMeta.width}×${videoMeta.height}`
                          : ''}
                        {videoMeta && videoMeta.durationSec > 0
                          ? ` • ${formatTimecode(videoMeta.durationSec)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {videoMeta && videoMeta.width > 0 && (
                        <button
                          type="button"
                          onClick={captureFrameAsPoster}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#242938]"
                          title="Сделать обложку из текущего кадра"
                        >
                          <Camera className="h-3.5 w-3.5 text-[#ff3358]" />
                          Кадр на обложку
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#242938]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Заменить
                      </button>
                      <button
                        type="button"
                        onClick={clearSelectedVideo}
                        className="inline-flex items-center gap-1 rounded-xl bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Убрать
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer flex-col items-center justify-center text-center"
                >
                  <UploadCloud className="mb-2 h-10 w-10 text-[#9aa3b2]" />
                  <p className="text-sm font-semibold text-white">
                    Перетащите видео сюда или нажмите для выбора
                  </p>
                  <p className="mt-1 text-xs text-[#9aa3b2]">MP4, WebM или MOV до 50 МБ</p>
                </button>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                Название видео *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Как работает HLS-плеер с превью"
                className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                Описание и таймкоды глав
              </label>
              <textarea
                rows={7}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={'Расскажите о видео...\n\nПример глав:\n00:00 Вступление\n01:25 Основная часть'}
                className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                  Категория
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
                >
                  {UPLOAD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                  Теги (через запятую)
                </label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="обзор, технологии, nextjs"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff3358] py-3 text-sm font-semibold text-white transition hover:bg-[#ff4769]"
            >
              Опубликовать видео
            </button>
          </div>

          <div className="space-y-5">
            <div className="rounded-3xl border border-white/[0.08] bg-[#13161d] p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ImageIcon className="h-4 w-4 text-[#ff3358]" />
                  Обложка (постер)
                </span>
                {thumbPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setThumbWithPreview(null)}
                    className="text-xs text-red-400 hover:underline"
                  >
                    Сбросить
                  </button>
                )}
              </div>
              <label className="block cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c10]">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setThumbWithPreview(e.target.files?.[0] ?? null)}
                />
                {thumbPreviewUrl ? (
                  <img
                    src={thumbPreviewUrl}
                    alt="Превью обложки"
                    className="aspect-video w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center p-4 text-center text-xs text-[#9aa3b2]">
                    <span>Если не загрузить свою обложку,</span>
                    <span className="mt-1 text-white">кадр выберется из видео автоматически</span>
                  </div>
                )}
              </label>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-[#13161d] p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <Clock className="h-4 w-4 text-[#ff3358]" />
                Распознанные главы ({parsedChapters.length})
              </div>
              {parsedChapters.length === 0 ? (
                <p className="text-xs leading-relaxed text-[#9aa3b2]">
                  Добавьте строки формата <code className="text-white">00:00 Вступление</code> в описание — плеер автоматически разобьёт шкалу на главы.
                </p>
              ) : (
                <ul className="space-y-2">
                  {parsedChapters.map((ch) => (
                    <li
                      key={ch.startSec}
                      className="flex items-center gap-2.5 rounded-xl bg-[#0b0c10] px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-semibold text-[#ff6b86]">
                        {formatTimecode(ch.startSec)}
                      </span>
                      <span className="truncate text-white">{ch.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
