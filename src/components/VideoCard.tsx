'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { EyeOff, MoreVertical, RotateCcw, UserX } from 'lucide-react';
import { formatRelativeTime, formatViews } from '@/lib/format';
import { formatTimecode } from '@/lib/timecodes';
import type { VideoDTO } from '@/lib/videos';
import { useAuth } from './AuthContext';
import { ChannelAvatar } from './ChannelAvatar';

interface VideoCardProps {
  video: VideoDTO;
  compact?: boolean;
  allowHide?: boolean;
  onHiddenChange?: () => void;
}

export function VideoCard({
  video,
  compact = false,
  allowHide = true,
  onHiddenChange,
}: VideoCardProps) {
  const { refreshAuth } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [hiddenState, setHiddenState] = useState<{
    type: 'video' | 'channel';
    label: string;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  async function handleHide(targetType: 'video' | 'channel') {
    setMenuOpen(false);
    const targetId = targetType === 'video' ? video.id : video.author_id;
    const res = await fetch('/api/filters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType, targetId }),
    });
    if (res.ok) {
      setHiddenState({
        type: targetType,
        label:
          targetType === 'video'
            ? 'Видео убрано из рекомендаций'
            : `Канал «${video.author.name}» скрыт`,
      });
      await refreshAuth();
      onHiddenChange?.();
    }
  }

  async function handleUndo() {
    if (!hiddenState) return;
    const targetId = hiddenState.type === 'video' ? video.id : video.author_id;
    const res = await fetch('/api/filters', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType: hiddenState.type, targetId }),
    });
    if (res.ok) {
      setHiddenState(null);
      await refreshAuth();
      onHiddenChange?.();
    }
  }

  if (hiddenState) {
    return (
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#13161d] p-4 ${
          compact ? 'text-xs' : 'min-h-[140px] text-sm'
        }`}
      >
        <div className="min-w-0">
          <p className="font-medium text-white">{hiddenState.label}</p>
          <p className="mt-1 text-xs text-[#9aa3b2]">
            Вы больше не увидите это в ленте и поиске.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleUndo()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#242938]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#ff3358]" />
          Отменить
        </button>
      </div>
    );
  }

  const thumbUrl = video.thumbnail_url ?? null;
  const progressPct =
    video.last_position_sec && video.duration_sec > 0
      ? Math.min(100, Math.round((video.last_position_sec / video.duration_sec) * 100))
      : 0;

  if (compact) {
    return (
      <div className="group relative flex gap-3 rounded-xl p-1.5 transition hover:bg-[#13161d]">
        <Link
          href={`/watch/${video.id}`}
          className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-xl bg-[#13161d]"
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={video.title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-[#9aa3b2]">
              Нет превью
            </div>
          )}
          <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white">
            {formatTimecode(video.duration_sec)}
          </span>
          {progressPct > 0 && (
            <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/20">
              <div className="h-full bg-[#ff3358]" style={{ width: `${progressPct}%` }} />
            </div>
          )}
        </Link>

        <div className="min-w-0 flex-1 pr-6">
          <Link
            href={`/watch/${video.id}`}
            className="line-clamp-2 text-sm font-semibold leading-snug text-white hover:text-[#ff6b86]"
          >
            {video.title}
          </Link>
          <Link
            href={`/channel/@${video.author.handle}`}
            className="mt-1 block truncate text-xs text-[#9aa3b2] hover:text-white"
          >
            {video.author.name}
          </Link>
          <p className="mt-0.5 text-xs text-[#9aa3b2]">
            {formatViews(video.views_count)} • {formatRelativeTime(video.created_at)}
          </p>
        </div>

        {allowHide && (
          <div ref={menuRef} className="absolute top-1.5 right-1.5">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-lg p-1 text-[#9aa3b2] opacity-80 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
              aria-label="Действия с видео"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-20 mt-1 w-52 rounded-xl border border-white/10 bg-[#1b1f2a] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => void handleHide('video')}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                >
                  <EyeOff className="h-3.5 w-3.5 text-[#9aa3b2]" />
                  Не интересует
                </button>
                <button
                  type="button"
                  onClick={() => void handleHide('channel')}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                >
                  <UserX className="h-3.5 w-3.5 text-[#9aa3b2]" />
                  Скрыть канал
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="group relative flex flex-col">
      <Link
        href={`/watch/${video.id}`}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#13161d]"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={video.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-[#9aa3b2]">
            Обработка превью...
          </div>
        )}
        <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/80 px-2 py-0.5 font-mono text-xs font-medium text-white backdrop-blur-sm">
          {formatTimecode(video.duration_sec)}
        </span>
        {progressPct > 0 && (
          <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/25">
            <div className="h-full bg-[#ff3358]" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </Link>

      <div className="mt-3 flex items-start gap-3">
        <Link
          href={`/channel/@${video.author.handle}`}
          className="mt-0.5 shrink-0 transition hover:opacity-90"
          title={video.author.name}
        >
          <ChannelAvatar
            name={video.author.name}
            avatarColor={video.author.avatar_color}
            avatarUrl={video.author.avatar_url}
            className="h-9 w-9 text-sm"
          />
        </Link>

        <div className="min-w-0 flex-1 pr-6">
          <Link
            href={`/watch/${video.id}`}
            className="line-clamp-2 text-[15px] font-semibold leading-snug text-white transition hover:text-[#ff6b86]"
          >
            {video.title}
          </Link>
          <Link
            href={`/channel/@${video.author.handle}`}
            className="mt-1 block truncate text-xs font-medium text-[#9aa3b2] hover:text-white"
          >
            {video.author.name}
          </Link>
          <p className="mt-0.5 text-xs text-[#9aa3b2]">
            {formatViews(video.views_count)} • {formatRelativeTime(video.created_at)}
          </p>
        </div>

        {allowHide && (
          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-lg p-1.5 text-[#9aa3b2] transition hover:bg-white/10 hover:text-white"
              aria-label="Параметры рекомендации"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-white/10 bg-[#1b1f2a] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => void handleHide('video')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                >
                  <EyeOff className="h-4 w-4 text-[#9aa3b2]" />
                  Не интересует
                </button>
                <button
                  type="button"
                  onClick={() => void handleHide('channel')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                >
                  <UserX className="h-4 w-4 text-[#9aa3b2]" />
                  Скрыть канал «{video.author.name}»
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
