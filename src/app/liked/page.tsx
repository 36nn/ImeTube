'use client';

import React, { useEffect, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { VideoCard } from '@/components/VideoCard';
import type { VideoDTO } from '@/lib/videos';

export default function LikedPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      const t = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(t);
    }
    let active = true;
    fetch('/api/videos?feed=liked', { cache: 'no-store' })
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
  }, [authLoading, user]);

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center">
        <ThumbsUp className="mx-auto mb-3 h-10 w-10 text-[#ff3358]" />
        <h1 className="text-xl font-bold text-white">Понравившиеся видео</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Войдите в аккаунт, чтобы видеть список роликов, которые вы отметили лайком.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-xl bg-[#ff3358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ff4769]"
        >
          Войти
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Понравившиеся</h1>
        <p className="mt-1 text-xs text-[#9aa3b2]">Ролики, отмеченные вами как «Нравится».</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          Вы ещё не поставили ни одного лайка.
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
