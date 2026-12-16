'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Eye, EyeOff, RotateCcw, Settings, Video } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { ChannelAvatar } from '@/components/ChannelAvatar';
import { VideoCard } from '@/components/VideoCard';
import { formatSubscribers, formatViews } from '@/lib/format';
import type { VideoDTO } from '@/lib/videos';

interface ChannelResponse {
  channel: {
    id: string;
    handle: string;
    name: string;
    avatar_color: string;
    avatar_url: string | null;
    banner_url: string | null;
    bio: string;
    subscribers_count: number;
    total_views: number;
    created_at: number;
  };
  isSubscribed: boolean;
  isHidden: boolean;
  videos: VideoDTO[];
}

export default function ChannelPage() {
  const params = useParams<{ handle: string }>();
  const handle = params.handle;
  const { user, openAuthModal, refreshAuth } = useAuth();
  const [data, setData] = useState<ChannelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/channels/${encodeURIComponent(handle)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (res.ok) {
          setData(await res.json());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle]);

  async function handleSubscribe() {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!data) return;
    const res = await fetch(`/api/channels/${data.channel.handle}/subscribe`, {
      method: 'POST',
    });
    if (!res.ok) return;
    const updated = await res.json();
    setData((prev) =>
      prev
        ? {
            ...prev,
            isSubscribed: updated.isSubscribed,
            channel: {
              ...prev.channel,
              subscribers_count: updated.subscribers_count,
            },
          }
        : prev
    );
    await refreshAuth();
  }

  async function handleToggleHideChannel() {
    if (!data) return;
    const res = await fetch('/api/filters', {
      method: data.isHidden ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType: 'channel', targetId: data.channel.id }),
    });
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, isHidden: !prev.isHidden } : prev));
      await refreshAuth();
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="h-52 animate-pulse rounded-3xl bg-[#13161d]" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-[#13161d] p-10 text-center">
        <h1 className="text-xl font-bold text-white">Канал не найден</h1>
      </div>
    );
  }

  const { channel, isSubscribed, isHidden, videos } = data;
  const isOwner = user?.id === channel.id;

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="mb-8 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#13161d]">
        {/* Banner */}
        <div className="h-32 w-full overflow-hidden border-b border-white/[0.06] sm:h-44">
          {channel.banner_url ? (
            <img
              src={channel.banner_url}
              alt={`Баннер канала ${channel.name}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className="h-full w-full"
              style={{
                background: `linear-gradient(135deg, ${channel.avatar_color}38 0%, #161a24 55%, #ff335820 100%)`,
              }}
            />
          )}
        </div>

        {/* Channel Info Bar — strictly below banner, never overlaps */}
        <div className="flex flex-col gap-5 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <ChannelAvatar
              name={channel.name}
              avatarColor={channel.avatar_color}
              avatarUrl={channel.avatar_url}
              className="h-20 w-20 border-2 border-white/10 text-3xl shadow-lg sm:h-24 sm:w-24"
            />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold text-white">{channel.name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9aa3b2]">
                <span className="font-mono text-[#f3f5f8]">@{channel.handle}</span>
                <span>•</span>
                <span>{formatSubscribers(channel.subscribers_count)}</span>
                <span>•</span>
                <span>{videos.length} видео</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  {formatViews(channel.total_views)}
                </span>
              </div>
              {channel.bio && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#f3f5f8]/90">
                  {channel.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isOwner ? (
              <Link
                href="/studio?tab=channel"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#1b1f2a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242938]"
              >
                <Settings className="h-4 w-4 text-[#ff3358]" />
                Настроить канал
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleSubscribe()}
                  className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                    isSubscribed
                      ? 'bg-[#1b1f2a] text-white hover:bg-[#242938]'
                      : 'bg-white text-[#0b0c10] hover:bg-white/90'
                  }`}
                >
                  {isSubscribed ? 'Вы подписаны' : 'Подписаться'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleHideChannel()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#1b1f2a] px-4 py-2.5 text-xs font-medium text-[#9aa3b2] transition hover:text-white"
                >
                  {isHidden ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 text-[#ff3358]" />
                      Вернуть в ленту
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Скрыть из рекомендаций
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2 text-base font-semibold text-white">
        <Video className="h-5 w-5 text-[#ff3358]" />
        Видео канала
      </div>

      {videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          {isOwner ? (
            <>
              На вашем канале пока нет видео.{' '}
              <Link href="/upload" className="text-[#ff6b86] hover:underline">
                Загрузить первое видео
              </Link>
            </>
          ) : (
            'На этом канале пока нет опубликованных видео.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} allowHide={false} />
          ))}
        </div>
      )}
    </div>
  );
}
