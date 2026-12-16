'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { VideoCard } from '@/components/VideoCard';
import { CATEGORIES } from '@/lib/format';
import type { VideoDTO } from '@/lib/videos';

export default function HomePage() {
  const { user, openAuthModal } = useAuth();
  const [category, setCategory] = useState<string>('Все');
  const [sort, setSort] = useState<'recommended' | 'newest' | 'popular'>('recommended');
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      feed: 'home',
      sort,
    });
    if (category !== 'Все') params.set('category', category);
    fetch(`/api/videos?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setVideos(data.videos ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, sort]);

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Filter Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                category === cat
                  ? 'bg-white text-[#0b0c10]'
                  : 'bg-[#13161d] text-[#f3f5f8] hover:bg-[#1b1f2a]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#13161d] p-1 text-xs">
          <SlidersHorizontal className="ml-2 h-3.5 w-3.5 text-[#9aa3b2]" />
          {(
            [
              { id: 'recommended', label: 'Для вас' },
              { id: 'newest', label: 'Новые' },
              { id: 'popular', label: 'Популярные' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSort(item.id)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                sort === item.id
                  ? 'bg-[#1b1f2a] text-white'
                  : 'text-[#9aa3b2] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Video Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
              <div className="flex gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-[#13161d]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-5/6 animate-pulse rounded bg-[#13161d]" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-[#13161d]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-[#13161d] px-6 py-16 text-center">
          <Sparkles className="mb-3 h-9 w-9 text-[#ff3358]" />
          <h2 className="text-xl font-bold text-white">
            {category === 'Все'
              ? 'Добро пожаловать в ImeTube'
              : `В категории «${category}» пока нет видео`}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#9aa3b2]">
            {category === 'Все'
              ? 'Платформа готова к работе: быстрый HLS-плеер с главами, превью на перемотке, ветки комментариев и чистая лента.'
              : 'Попробуйте выбрать другую категорию или загрузите первый ролик в этот раздел.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 rounded-full bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#ff4769]"
            >
              <Upload className="h-4 w-4" />
              Загрузить видео
            </Link>
            {!user && (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="rounded-full border border-white/10 bg-[#1b1f2a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242938]"
              >
                Создать канал
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {videos.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
