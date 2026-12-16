'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { EyeOff, RotateCcw, ShieldCheck, UserX } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { ChannelAvatar } from '@/components/ChannelAvatar';

interface HiddenVideo {
  target_id: string;
  title: string;
  thumbnail_url: string | null;
  author_name: string;
  author_handle: string;
}

interface HiddenChannel {
  target_id: string;
  name: string;
  handle: string;
  avatar_color: string;
  avatar_url: string | null;
}

export default function FiltersPage() {
  const { refreshAuth } = useAuth();
  const [hiddenVideos, setHiddenVideos] = useState<HiddenVideo[]>([]);
  const [hiddenChannels, setHiddenChannels] = useState<HiddenChannel[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFilters = useCallback(async () => {
    const res = await fetch('/api/filters', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setHiddenVideos(data.hiddenVideos ?? []);
    setHiddenChannels(data.hiddenChannels ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/filters', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setHiddenVideos(data.hiddenVideos ?? []);
        setHiddenChannels(data.hiddenChannels ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function restore(targetType: 'video' | 'channel', targetId: string) {
    const res = await fetch('/api/filters', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType, targetId }),
    });
    if (res.ok) {
      await loadFilters();
      await refreshAuth();
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-6 w-6 text-[#ff3358]" />
          <h1 className="text-2xl font-bold text-white">Контроль рекомендаций</h1>
        </div>
        <p className="mt-1 text-sm text-[#9aa3b2]">
          На ImeTube кнопки «Не интересует» и «Скрыть канал» работают по-настоящему — скрытое не возвращается в ленту, пока вы сами этого не захотите.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-[#13161d]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#13161d]" />
        </div>
      ) : hiddenVideos.length === 0 && hiddenChannels.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          У вас пока нет скрытых каналов или роликов. Используйте меню «⋮» на любой карточке видео, чтобы убрать ненужное из ленты.
        </div>
      ) : (
        <div className="space-y-8">
          {hiddenChannels.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <UserX className="h-4 w-4 text-[#ff3358]" />
                Скрытые каналы ({hiddenChannels.length})
              </h2>
              <div className="space-y-2.5">
                {hiddenChannels.map((ch) => (
                  <div
                    key={ch.target_id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161d] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <ChannelAvatar
                        name={ch.name}
                        avatarColor={ch.avatar_color}
                        avatarUrl={ch.avatar_url}
                        className="h-10 w-10 text-sm"
                      />
                      <div>
                        <Link
                          href={`/channel/@${ch.handle}`}
                          className="text-sm font-semibold text-white hover:text-[#ff6b86]"
                        >
                          {ch.name}
                        </Link>
                        <p className="text-xs text-[#9aa3b2]">@{ch.handle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void restore('channel', ch.target_id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#242938]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#ff3358]" />
                      Вернуть в ленту
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {hiddenVideos.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <EyeOff className="h-4 w-4 text-[#ff3358]" />
                Скрытые видео ({hiddenVideos.length})
              </h2>
              <div className="space-y-2.5">
                {hiddenVideos.map((v) => (
                  <div
                    key={v.target_id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161d] p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="aspect-video w-24 shrink-0 overflow-hidden rounded-xl bg-[#0b0c10]">
                        {v.thumbnail_url && (
                          <img
                            src={v.thumbnail_url}
                            alt={v.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{v.title}</p>
                        <p className="text-xs text-[#9aa3b2]">
                          {v.author_name} (@{v.author_handle})
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void restore('video', v.target_id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1b1f2a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#242938]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#ff3358]" />
                      Вернуть
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
