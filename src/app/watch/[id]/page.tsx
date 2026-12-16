'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { ChannelAvatar } from '@/components/ChannelAvatar';
import { CommentsSection } from '@/components/CommentsSection';
import { TimecodeText } from '@/components/TimecodeText';
import { VideoCard } from '@/components/VideoCard';
import { VideoPlayer, type VideoPlayerHandle } from '@/components/VideoPlayer';
import { formatRelativeTime, formatSubscribers, formatViews } from '@/lib/format';
import { formatTimecode } from '@/lib/timecodes';
import type { VideoChapterDTO, VideoDTO } from '@/lib/videos';

interface WatchPayload {
  video: VideoDTO;
  chapters: VideoChapterDTO[];
  isSubscribed: boolean;
  subscribersCount: number;
  userReaction: -1 | 0 | 1;
  lastPositionSec: number;
  related: VideoDTO[];
}

export default function WatchPage() {
  const params = useParams<{ id: string }>();
  const videoId = params.id;
  const { user, openAuthModal } = useAuth();

  const playerRef = useRef<VideoPlayerHandle>(null);
  const [data, setData] = useState<WatchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [theaterMode, setTheaterMode] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [initialSeekSec, setInitialSeekSec] = useState<number>(0);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareWithTime, setShareWithTime] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadVideo = useCallback(async () => {
    try {
      const res = await fetch(`/api/videos/${videoId}`, { cache: 'no-store' });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (!res.ok) return;
      const payload = (await res.json()) as WatchPayload;
      setData(payload);

      const urlParams = new URLSearchParams(window.location.search);
      const tParam = Number(urlParams.get('t'));
      if (Number.isFinite(tParam) && tParam > 0) {
        setInitialSeekSec(tParam);
      } else if (payload.lastPositionSec > 1) {
        setInitialSeekSec(payload.lastPositionSec);
      }
    } finally {
      setLoading(false);
    }
  }, [videoId]);

  useEffect(() => {
    void loadVideo();
  }, [loadVideo]);

  async function handleReaction(value: -1 | 1) {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!data) return;
    const res = await fetch(`/api/videos/${videoId}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    if (!res.ok) return;
    const updated = await res.json();
    setData((prev) =>
      prev
        ? {
            ...prev,
            userReaction: updated.userReaction,
            video: {
              ...prev.video,
              likes_count: updated.likes_count,
              dislikes_count: updated.dislikes_count,
            },
          }
        : prev
    );
  }

  async function handleSubscribe() {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!data) return;
    const res = await fetch(`/api/channels/${data.video.author.handle}/subscribe`, {
      method: 'POST',
    });
    if (!res.ok) return;
    const updated = await res.json();
    setData((prev) =>
      prev
        ? {
            ...prev,
            isSubscribed: updated.isSubscribed,
            subscribersCount: updated.subscribers_count,
          }
        : prev
    );
  }

  async function handleCopyShareLink() {
    const url = new URL(window.location.href);
    url.searchParams.delete('t');
    if (shareWithTime) {
      const sec = Math.floor(playerRef.current?.getCurrentTime() ?? currentTime);
      if (sec > 0) url.searchParams.set('t', String(sec));
    }
    await navigator.clipboard.writeText(url.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-6">
        <div className="aspect-video w-full max-w-5xl animate-pulse rounded-2xl bg-[#13161d]" />
        <div className="h-8 w-2/3 animate-pulse rounded-xl bg-[#13161d]" />
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-[#13161d] p-10 text-center">
        <h1 className="text-xl font-bold text-white">Видео не найдено</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Возможно, ролик был удалён автором или ссылка неверна.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white"
        >
          На главную
        </Link>
      </div>
    );
  }

  const { video, chapters, isSubscribed, subscribersCount, userReaction, related } = data;
  const activeChapterIdx = chapters.reduce((acc, ch, idx) => {
    return currentTime >= ch.start_sec ? idx : acc;
  }, 0);

  const playerBlock = (
    <VideoPlayer
      ref={playerRef}
      video={video}
      chapters={chapters}
      initialPositionSec={initialSeekSec}
      theaterMode={theaterMode}
      onToggleTheater={() => setTheaterMode((v) => !v)}
      onTimeUpdate={setCurrentTime}
    />
  );

  return (
    <div className="mx-auto max-w-[1600px]">
      {theaterMode && <div className="mb-6">{playerBlock}</div>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          {!theaterMode && <div className="mb-4">{playerBlock}</div>}

          <h1 className="text-xl font-bold leading-snug text-white sm:text-2xl">
            {video.title}
          </h1>

          {/* Channel & Action Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link href={`/channel/@${video.author.handle}`} className="shrink-0">
                <ChannelAvatar
                  name={video.author.name}
                  avatarColor={video.author.avatar_color}
                  avatarUrl={video.author.avatar_url}
                  className="h-11 w-11 text-base"
                />
              </Link>
              <div>
                <Link
                  href={`/channel/@${video.author.handle}`}
                  className="font-semibold text-white hover:text-[#ff6b86]"
                >
                  {video.author.name}
                </Link>
                <p className="text-xs text-[#9aa3b2]">{formatSubscribers(subscribersCount)}</p>
              </div>

              {user?.id !== video.author_id && (
                <button
                  type="button"
                  onClick={() => void handleSubscribe()}
                  className={`ml-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    isSubscribed
                      ? 'bg-[#1b1f2a] text-white hover:bg-[#242938]'
                      : 'bg-white text-[#0b0c10] hover:bg-white/90'
                  }`}
                >
                  {isSubscribed ? 'Вы подписаны' : 'Подписаться'}
                </button>
              )}
            </div>

            <div className="relative flex flex-wrap items-center gap-2">
              <div className="flex items-center overflow-hidden rounded-full border border-white/10 bg-[#13161d]">
                <button
                  type="button"
                  onClick={() => void handleReaction(1)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium transition hover:bg-white/10 ${
                    userReaction === 1 ? 'text-[#ff3358]' : 'text-white'
                  }`}
                >
                  <ThumbsUp className="h-4 w-4" />
                  <span>{video.likes_count}</span>
                </button>
                <div className="h-5 w-px bg-white/10" />
                <button
                  type="button"
                  onClick={() => void handleReaction(-1)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm transition hover:bg-white/10 ${
                    userReaction === -1 ? 'text-[#ff3358]' : 'text-[#9aa3b2] hover:text-white'
                  }`}
                  aria-label="Не нравится"
                >
                  <ThumbsDown className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShareOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#13161d] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1b1f2a]"
              >
                <Share2 className="h-4 w-4" />
                Поделиться
              </button>

              {shareOpen && (
                <div className="absolute top-12 right-0 z-30 w-72 rounded-2xl border border-white/10 bg-[#13161d] p-4 shadow-2xl">
                  <p className="mb-2 text-sm font-semibold text-white">Ссылка на видео</p>
                  <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-[#9aa3b2]">
                    <input
                      type="checkbox"
                      checked={shareWithTime}
                      onChange={(e) => setShareWithTime(e.target.checked)}
                      className="accent-[#ff3358]"
                    />
                    Начать с момента {formatTimecode(currentTime)}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff3358] py-2 text-xs font-semibold text-white hover:bg-[#ff4769]"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                    {copied ? 'Скопировано!' : 'Копировать ссылку'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Chapters Strip */}
          {chapters.length > 0 && (
            <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#13161d] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#9aa3b2] uppercase">
                <Clock className="h-4 w-4 text-[#ff3358]" />
                Главы видео ({chapters.length})
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {chapters.map((ch, idx) => {
                  const isActive = idx === activeChapterIdx;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => playerRef.current?.seekTo(ch.start_sec)}
                      className={`flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition ${
                        isActive
                          ? 'border-[#ff3358]/50 bg-[#ff3358]/15 text-white'
                          : 'border-white/[0.06] bg-[#1b1f2a]/70 text-[#f3f5f8] hover:bg-[#1b1f2a]'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold text-[#ff6b86]">
                        {formatTimecode(ch.start_sec)}
                      </span>
                      <span className="mt-1 max-w-[180px] truncate text-xs font-medium">
                        {ch.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description Card */}
          <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#13161d] p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-white">
              <span>{formatViews(video.views_count)}</span>
              <span className="text-[#9aa3b2]">•</span>
              <span>{formatRelativeTime(video.created_at)}</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-[#f3f5f8]">
                {video.category}
              </span>
              {video.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/search?q=${encodeURIComponent(tag)}`}
                  className="text-[#9aa3b2] hover:text-[#ff6b86]"
                >
                  #{tag}
                </Link>
              ))}
            </div>

            <div
              className={`whitespace-pre-wrap text-sm leading-relaxed text-[#f3f5f8] ${
                descExpanded ? '' : 'line-clamp-3'
              }`}
            >
              <TimecodeText
                text={video.description || 'Описание отсутствует.'}
                onSeek={(sec) => playerRef.current?.seekTo(sec)}
              />
            </div>

            {video.description.length > 140 && (
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#ff6b86] hover:underline"
              >
                {descExpanded ? (
                  <>
                    Свернуть <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Показать полностью <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            )}
          </div>

          <CommentsSection
            videoId={video.id}
            videoAuthorId={video.author_id}
            onSeek={(sec) => playerRef.current?.seekTo(sec)}
          />
        </div>

        {/* Recommendations Column */}
        <aside className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-white">Далее в рекомендациях</h2>
            <Link href="/filters" className="text-xs text-[#9aa3b2] hover:text-white">
              Настроить фильтры
            </Link>
          </div>
          <div className="space-y-2">
            {related.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.06] bg-[#13161d] p-5 text-xs text-[#9aa3b2]">
                Других видео пока нет.
              </div>
            ) : (
              related.map((item) => <VideoCard key={item.id} video={item} compact />)
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
