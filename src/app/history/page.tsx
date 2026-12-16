'use client';

import React, { useEffect, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { VideoCard } from '@/components/VideoCard';
import type { VideoDTO } from '@/lib/videos';

export default function HistoryPage() {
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
    fetch('/api/videos?feed=history', { cache: 'no-store' })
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

  async function handleClearHistory() {
    if (!confirm('Очистить всю историю просмотров?')) return;
    const res = await fetch('/api/history', { method: 'DELETE' });
    if (res.ok) {
      setVideos([]);
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center">
        <History className="mx-auto mb-3 h-10 w-10 text-[#ff3358]" />
        <h1 className="text-xl font-bold text-white">История просмотров</h1>
        <p className="mt-2 text-sm text-[#9aa3b2]">
          Войдите, чтобы продолжать просмотр с того места, где остановились.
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
          <h1 className="text-2xl font-bold text-white">История просмотров</h1>
          <p className="mt-1 text-xs text-[#9aa3b2]">
            Позиция воспроизведения сохраняется автоматически каждые 5 секунд.
          </p>
        </div>
        {videos.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClearHistory()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#13161d] px-4 py-2 text-xs font-medium text-[#9aa3b2] transition hover:bg-[#1b1f2a] hover:text-white"
          >
            <Trash2 className="h-4 w-4 text-red-400" />
            Очистить историю
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13161d] p-10 text-center text-sm text-[#9aa3b2]">
          История просмотров пуста.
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
