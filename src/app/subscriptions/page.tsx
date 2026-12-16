'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { ChannelAvatar } from '@/components/ChannelAvatar';
import { VideoCard } from '@/components/VideoCard';
import type { VideoDTO } from '@/lib/videos';

interface SubChannel {
  id: string;
  handle: string;
  name: string;
  avatar_color: string;
  avatar_url: string | null;
}

export default function SubscriptionsPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [channels, setChannels] = useState<SubChannel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      const t = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(t);
    }
    let active = true;
    fetch('/api/videos?feed=subscriptions', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setVideos(data.videos ?? []);
        setChannels(data.subscribedChannels ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-[#ff3358]" />
        <h1 className="text-xl font-bold text-white">Лента подписок</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Чистая хронологическая лента без подмешивания чужих репостов и рекламы. Войдите, чтобы увидеть видео ваших авторов.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
        >
          Войти в аккаунт
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Подписки</h1>
          <p className="mt-1 text-xs text-[#9aa3b2]">
            Только свежие ролики от каналов, на которые вы подписаны — в хронологическом порядке.
          </p>
        </div>
      </div>

      {channels.length > 0 && (
        <div className="mb-6 flex gap-3 overflow-x-auto pb-2">
          {channels.map((ch) => (
            <Link
              key={ch.id}
              href={`/channel/@${ch.handle}`}
              className="flex shrink-0 items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#13161d] py-1.5 pr-4 pl-1.5 transition hover:bg-[#1b1f2a]"
            >
              <ChannelAvatar
                name={ch.name}
                avatarColor={ch.avatar_color}
                avatarUrl={ch.avatar_url}
                className="h-8 w-8 text-xs"
              />
              <span className="text-xs font-semibold text-white">{ch.name}</span>
            </Link>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          Вы пока не подписаны ни на один канал или у них ещё нет новых видео.{' '}
          <Link href="/" className="text-[#ff6b86] hover:underline">
            Перейти на главную
          </Link>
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
