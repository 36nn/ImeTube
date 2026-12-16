'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { VideoCard } from '@/components/VideoCard';
import type { VideoDTO } from '@/lib/videos';

function SearchInner() {
  const searchParams = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ feed: 'search', sort: 'recommended' });
    if (q.trim()) params.set('q', q.trim());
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
  }, [q]);

  return (
    <div className="mx-auto max-w-[1600px]">
      <div className="mb-6 flex items-center gap-3">
        <Search className="h-5 w-5 text-[#ff3358]" />
        <div>
          <h1 className="text-xl font-bold text-white">
            {q.trim() ? `Результаты поиска: «${q}»` : 'Поиск по ImeTube'}
          </h1>
          <p className="text-xs text-[#9aa3b2]">
            Скрытые каналы и видео автоматически исключаются из выдачи.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          По запросу «{q}» ничего не найдено.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#9aa3b2]">Поиск...</div>}>
      <SearchInner />
    </Suspense>
  );
}
