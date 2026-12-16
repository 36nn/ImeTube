'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  Clapperboard,
  Edit3,
  Eye,
  Image as ImageIcon,
  Plus,
  Settings,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { ChannelAvatar } from '@/components/ChannelAvatar';
import { AVATAR_COLORS, formatRelativeTime, UPLOAD_CATEGORIES } from '@/lib/format';
import { createClient } from '@/lib/supabase/client';
import { formatTimecode } from '@/lib/timecodes';
import type { VideoDTO } from '@/lib/videos';

function StudioInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'channel' ? 'channel' : 'videos';
  const [tab, setTab] = useState<'videos' | 'channel'>(initialTab);

  const { user, loading: authLoading, openAuthModal, refreshAuth } = useAuth();
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<VideoDTO | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState('');
  const [saving, setSaving] = useState(false);

  // Channel profile customization state
  const [channelName, setChannelName] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [channelColor, setChannelColor] = useState(AVATAR_COLORS[0]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadMyVideos = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/videos?feed=mine', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setVideos(data.videos ?? []);
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      const t = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(t);
    }
    let active = true;
    const t = setTimeout(() => {
      if (!active) return;
      setChannelName(user.name);
      setChannelBio(user.bio ?? '');
      setChannelColor(user.avatar_color);
    }, 0);

    fetch('/api/videos?feed=mine', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setVideos(data.videos ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [authLoading, user]);

  useEffect(() => {
    const hasProcessing = videos.some((v) => v.status === 'processing');
    if (!hasProcessing) return;
    const t = setInterval(() => void loadMyVideos(), 2000);
    return () => clearInterval(t);
  }, [videos, loadMyVideos]);

  useEffect(() => {
    if (!avatarFile) return;
    const url = URL.createObjectURL(avatarFile);
    const t = setTimeout(() => setAvatarPreview(url), 0);
    return () => {
      clearTimeout(t);
      URL.revokeObjectURL(url);
    };
  }, [avatarFile]);

  useEffect(() => {
    if (!bannerFile) return;
    const url = URL.createObjectURL(bannerFile);
    const t = setTimeout(() => setBannerPreview(url), 0);
    return () => {
      clearTimeout(t);
      URL.revokeObjectURL(url);
    };
  }, [bannerFile]);

  function startEdit(v: VideoDTO) {
    setEditing(v);
    setEditTitle(v.title);
    setEditDesc(v.description);
    setEditCat(v.category);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/videos/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc,
          category: editCat,
        }),
      });
      if (res.ok) {
        setEditing(null);
        await loadMyVideos();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteVideo(id: string) {
    if (!confirm('Удалить это видео безвозвратно?')) return;
    const res = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadMyVideos();
    }
  }

  async function handleSaveChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setProfileMsg(null);
    setProfileSaving(true);
    try {
      const supabase = createClient();
      let nextAvatarUrl = removeAvatar ? null : user.avatar_url;
      let nextBannerUrl = removeBanner ? null : user.banner_url;

      if (avatarFile) {
        if (avatarFile.size > 5 * 1024 * 1024) {
          throw new Error('Размер аватара не должен превышать 5 МБ');
        }
        const ext = avatarFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const key = `channels/${user.id}/avatar_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('media')
          .upload(key, avatarFile, { contentType: avatarFile.type, upsert: true });
        if (upErr) throw new Error(upErr.message);
        nextAvatarUrl = supabase.storage.from('media').getPublicUrl(key).data.publicUrl;
      }

      if (bannerFile) {
        if (bannerFile.size > 5 * 1024 * 1024) {
          throw new Error('Размер баннера не должен превышать 5 МБ');
        }
        const ext = bannerFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const key = `channels/${user.id}/banner_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('media')
          .upload(key, bannerFile, { contentType: bannerFile.type, upsert: true });
        if (upErr) throw new Error(upErr.message);
        nextBannerUrl = supabase.storage.from('media').getPublicUrl(key).data.publicUrl;
      }

      const res = await fetch('/api/channels/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: channelName.trim(),
          bio: channelBio,
          avatar_color: channelColor,
          avatar_url: nextAvatarUrl,
          banner_url: nextBannerUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileMsg({ type: 'err', text: data.error ?? 'Ошибка сохранения' });
        return;
      }
      setAvatarFile(null);
      setAvatarPreview(null);
      setBannerFile(null);
      setBannerPreview(null);
      setRemoveAvatar(false);
      setRemoveBanner(false);
      await refreshAuth();
      setProfileMsg({ type: 'ok', text: 'Настройки канала сохранены' });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ошибка соединения с сервером',
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleDeleteAccount() {
    if (!user || deleteConfirmText.trim() !== user.handle) return;
    setDeletingAccount(true);
    try {
      const res = await fetch('/api/channels/me', { method: 'DELETE' });
      if (res.ok) {
        await refreshAuth();
        router.push('/');
      }
    } finally {
      setDeletingAccount(false);
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center">
        <Clapperboard className="mx-auto mb-3 h-10 w-10 text-[#ff3358]" />
        <h1 className="text-xl font-bold text-white">Творческая студия</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Управляйте видео, оформлением канала и статистикой прямо на сайте.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
        >
          Войти в студию
        </button>
      </div>
    );
  }

  const totalViews = videos.reduce((s, v) => s + v.views_count, 0);
  const totalLikes = videos.reduce((s, v) => s + v.likes_count, 0);

  const effectiveBannerUrl = removeBanner
    ? null
    : bannerPreview ?? user?.banner_url ?? null;
  const effectiveAvatarUrl = removeAvatar
    ? null
    : avatarPreview ?? user?.avatar_url ?? null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Творческая студия</h1>
          <p className="mt-1 text-xs text-[#9aa3b2]">
            Управление каналом @{user?.handle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/[0.08] bg-[#13161d] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('videos')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-medium transition ${
                tab === 'videos' ? 'bg-[#1b1f2a] text-white' : 'text-[#9aa3b2] hover:text-white'
              }`}
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Видео ({videos.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('channel')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-medium transition ${
                tab === 'channel' ? 'bg-[#1b1f2a] text-white' : 'text-[#9aa3b2] hover:text-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Настройка канала
            </button>
          </div>

          <Link
            href="/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ff3358] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
          >
            <Plus className="h-4 w-4" />
            Загрузить видео
          </Link>
        </div>
      </div>

      {tab === 'videos' ? (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa3b2]">
                <Clapperboard className="h-4 w-4 text-[#ff3358]" />
                Всего роликов
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{videos.length}</p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa3b2]">
                <Eye className="h-4 w-4 text-[#3b82f6]" />
                Просмотры
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {totalViews.toLocaleString('ru-RU')}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa3b2]">
                <ThumbsUp className="h-4 w-4 text-emerald-400" />
                Лайки
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {totalLikes.toLocaleString('ru-RU')}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161d]">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#9aa3b2]">Загрузка...</div>
            ) : videos.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#9aa3b2]">
                У вас пока нет загруженных видео.{' '}
                <Link href="/upload" className="text-[#ff6b86] hover:underline">
                  Загрузить первое видео
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {videos.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 transition hover:bg-white/[0.02]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <Link
                        href={`/watch/${v.id}`}
                        className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-[#0b0c10]"
                      >
                        {v.thumbnail_url && (
                          <img
                            src={v.thumbnail_url}
                            alt={v.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[10px] text-white">
                          {formatTimecode(v.duration_sec)}
                        </span>
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/watch/${v.id}`}
                          className="block truncate text-sm font-semibold text-white hover:text-[#ff6b86]"
                        >
                          {v.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9aa3b2]">
                          <span>{v.category}</span>
                          <span>•</span>
                          <span>{v.views_count} просм.</span>
                          <span>•</span>
                          <span>{formatRelativeTime(v.created_at)}</span>
                          <span>•</span>
                          {v.status === 'ready' && (
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                              Опубликовано
                            </span>
                          )}
                          {v.status === 'processing' && (
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                              Обработка
                            </span>
                          )}
                          {v.status === 'failed' && (
                            <span className="rounded bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-400">
                              Ошибка
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3 py-2 text-xs font-medium text-white hover:bg-[#242938]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Изменить
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVideo(v.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Удалить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-6">
          {/* Live Header Preview */}
          <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#13161d]">
            <div className="h-28 w-full overflow-hidden border-b border-white/[0.06] sm:h-36">
              {effectiveBannerUrl ? (
                <img
                  src={effectiveBannerUrl}
                  alt="Предпросмотр баннера"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    background: `linear-gradient(135deg, ${channelColor}38 0%, #161a24 55%, #ff335820 100%)`,
                  }}
                />
              )}
            </div>
            <div className="flex items-center gap-4 px-6 py-5">
              {effectiveAvatarUrl ? (
                <img
                  src={effectiveAvatarUrl}
                  alt={channelName}
                  className="h-16 w-16 shrink-0 rounded-full border-2 border-white/10 object-cover"
                />
              ) : (
                <ChannelAvatar
                  name={channelName || user?.name || 'К'}
                  avatarColor={channelColor}
                  className="h-16 w-16 border-2 border-white/10 text-2xl"
                />
              )}
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-white">
                  {channelName || user?.name}
                </p>
                <p className="font-mono text-xs text-[#9aa3b2]">@{user?.handle}</p>
                {channelBio && (
                  <p className="mt-1 line-clamp-2 text-xs text-[#f3f5f8]/80">{channelBio}</p>
                )}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveChannel}
            className="space-y-5 rounded-3xl border border-white/[0.08] bg-[#13161d] p-6"
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-[#9aa3b2]">
                  Аватар канала (PNG/JPG/WebP, до 5 МБ)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1b1f2a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242938]">
                    <ImageIcon className="h-4 w-4 text-[#ff3358]" />
                    Выбрать файл
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        if (f) {
                          setAvatarFile(f);
                          setRemoveAvatar(false);
                        }
                      }}
                    />
                  </label>
                  {(effectiveAvatarUrl || user?.avatar_url) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarFile(null);
                        setAvatarPreview(null);
                        setRemoveAvatar(true);
                      }}
                      className="rounded-xl px-3 py-2 text-xs text-red-400 hover:bg-red-500/10"
                    >
                      Убрать фото
                    </button>
                  )}
                </div>

                <p className="mt-4 mb-2 text-xs font-medium text-[#9aa3b2]">
                  Цвет фона аватара (если без фото)
                </p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setChannelColor(color)}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        channelColor === color ? 'scale-110 border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: color }}
                      aria-label={`Цвет ${color}`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#9aa3b2]">
                  Баннер шапки (рекомендуется 1600×360, до 5 МБ)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1b1f2a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242938]">
                    <ImageIcon className="h-4 w-4 text-[#ff3358]" />
                    Загрузить баннер
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        if (f) {
                          setBannerFile(f);
                          setRemoveBanner(false);
                        }
                      }}
                    />
                  </label>
                  {(effectiveBannerUrl || user?.banner_url) && (
                    <button
                      type="button"
                      onClick={() => {
                        setBannerFile(null);
                        setBannerPreview(null);
                        setRemoveBanner(true);
                      }}
                      className="rounded-xl px-3 py-2 text-xs text-red-400 hover:bg-red-500/10"
                    >
                      Сбросить баннер
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                Название канала
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9aa3b2]">
                Описание канала
              </label>
              <textarea
                rows={4}
                maxLength={500}
                value={channelBio}
                onChange={(e) => setChannelBio(e.target.value)}
                placeholder="Расскажите зрителям, о чём ваш канал..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
              />
            </div>

            {profileMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  profileMsg.type === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/30 bg-red-500/10 text-red-300'
                }`}
              >
                {profileMsg.type === 'ok' && <Check className="h-4 w-4" />}
                {profileMsg.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href={`/channel/@${user?.handle}`}
                className="text-xs font-medium text-[#9aa3b2] hover:text-white"
              >
                Открыть страницу канала →
              </Link>
              <button
                type="submit"
                disabled={profileSaving}
                className="rounded-xl bg-[#ff3358] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#ff4769] disabled:opacity-50"
              >
                {profileSaving ? 'Сохранение...' : 'Сохранить изменения'}
              </button>
            </div>
          </form>

          {/* Danger Zone: Delete Account */}
          <div className="rounded-3xl border border-red-500/20 bg-red-500/[0.04] p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-300">
              <AlertTriangle className="h-4 w-4" />
              Удаление аккаунта и канала
            </div>
            <p className="mt-1.5 text-xs text-[#9aa3b2]">
              Аккаунт, все загруженные видео, комментарии и подписки будут удалены безвозвратно. Для подтверждения введите ваш никнейм{' '}
              <code className="font-mono text-white">{user?.handle}</code>:
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={user?.handle}
                className="rounded-xl border border-red-500/25 bg-[#0b0c10] px-3.5 py-2 text-xs text-white outline-none focus:border-red-400"
              />
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim() !== user?.handle}
                onClick={() => void handleDeleteAccount()}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deletingAccount ? 'Удаление...' : 'Удалить аккаунт навсегда'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#13161d] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Редактировать видео</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-[#9aa3b2] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">
                  Название
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">
                  Категория
                </label>
                <select
                  value={editCat}
                  onChange={(e) => setEditCat(e.target.value)}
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
                <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">
                  Описание и главы (таймкоды пересчитаются автоматически)
                </label>
                <textarea
                  rows={6}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-[#9aa3b2] hover:text-white"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#ff3358] px-5 py-2 text-xs font-semibold text-white hover:bg-[#ff4769] disabled:opacity-50"
                >
                  {saving ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#9aa3b2]">Загрузка студии...</div>}>
      <StudioInner />
    </Suspense>
  );
}
