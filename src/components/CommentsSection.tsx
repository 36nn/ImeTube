'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Pin,
  Reply,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import type { CommentNodeDTO } from '@/lib/videos';
import { useAuth } from './AuthContext';
import { ChannelAvatar } from './ChannelAvatar';
import { TimecodeText } from './TimecodeText';

interface CommentsSectionProps {
  videoId: string;
  videoAuthorId: string;
  onSeek: (seconds: number) => void;
}

export function CommentsSection({
  videoId,
  videoAuthorId,
  onSeek,
}: CommentsSectionProps) {
  const { user, openAuthModal } = useAuth();
  const [comments, setComments] = useState<CommentNodeDTO[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [sort, setSort] = useState<'popular' | 'newest'>('popular');
  const [loading, setLoading] = useState(true);
  const [newBody, setNewBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadComments = useCallback(async () => {
    try {
      const res = await fetch(`/api/videos/${videoId}/comments?sort=${sort}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setComments(data.comments ?? []);
      setTotalCount(data.totalCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, [sort, videoId]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  async function handleCreateComment(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    const text = newBody.trim();
    if (!text) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/videos/${videoId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text }),
      });
      if (res.ok) {
        setNewBody('');
        await loadComments();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-8 border-t border-white/[0.08] pt-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="h-5 w-5 text-[#ff3358]" />
          <h2 className="text-lg font-semibold text-white">
            Комментарии <span className="text-[#9aa3b2]">({totalCount})</span>
          </h2>
        </div>

        <div className="flex rounded-xl bg-[#13161d] p-1 text-xs">
          <button
            type="button"
            onClick={() => setSort('popular')}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              sort === 'popular'
                ? 'bg-[#1b1f2a] text-white'
                : 'text-[#9aa3b2] hover:text-white'
            }`}
          >
            Сначала популярные
          </button>
          <button
            type="button"
            onClick={() => setSort('newest')}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              sort === 'newest'
                ? 'bg-[#1b1f2a] text-white'
                : 'text-[#9aa3b2] hover:text-white'
            }`}
          >
            Сначала новые
          </button>
        </div>
      </div>

      {/* New Root Comment Form */}
      <form onSubmit={handleCreateComment} className="mb-6 flex items-start gap-3">
        <ChannelAvatar
          name={user ? user.name : '?'}
          avatarColor={user?.avatar_color ?? '#242938'}
          avatarUrl={user?.avatar_url}
          className="h-9 w-9 text-xs"
        />
        <div className="flex-1">
          <textarea
            rows={2}
            value={newBody}
            onFocus={() => {
              if (!user) openAuthModal('login');
            }}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder={
              user
                ? 'Оставьте комментарий... Можно указать таймкод вроде 00:14'
                : 'Войдите, чтобы написать комментарий'
            }
            className="w-full resize-none rounded-xl border border-white/10 bg-[#13161d] px-3.5 py-2.5 text-sm text-white placeholder-[#9aa3b2]/70 outline-none focus:border-[#ff3358]"
          />
          {newBody.trim().length > 0 && (
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewBody('')}
                className="rounded-xl px-3 py-1.5 text-xs font-medium text-[#9aa3b2] hover:bg-white/10 hover:text-white"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ff3358] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#ff4769] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Отправить
              </button>
            </div>
          )}
        </div>
      </form>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#13161d]" />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#13161d] p-8 text-center text-sm text-[#9aa3b2]">
          Пока нет комментариев. Начните обсуждение первым!
        </div>
      ) : (
        <div className="space-y-5">
          {comments.map((comment) => (
            <CommentNode
              key={comment.id}
              node={comment}
              depth={0}
              videoId={videoId}
              videoAuthorId={videoAuthorId}
              onSeek={(sec) => {
                onSeek(sec);
                document.getElementById('player-anchor')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'nearest',
                });
              }}
              onMutated={loadComments}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function CommentNode({
  node,
  depth,
  videoId,
  videoAuthorId,
  onSeek,
  onMutated,
}: {
  node: CommentNodeDTO;
  depth: number;
  videoId: string;
  videoAuthorId: string;
  onSeek: (seconds: number) => void;
  onMutated: () => Promise<void>;
}) {
  const { user, openAuthModal } = useAuth();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState(`@${node.author.handle} `);
  const [repliesExpanded, setRepliesExpanded] = useState(depth < 2);
  const [submitting, setSubmitting] = useState(false);

  const isVideoOwner = user?.id === videoAuthorId;
  const canDelete = user?.id === node.author_id || isVideoOwner;

  async function handleLike() {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const res = await fetch(`/api/comments/${node.id}/like`, { method: 'POST' });
    if (res.ok) await onMutated();
  }

  async function handlePin() {
    const res = await fetch(`/api/comments/${node.id}/pin`, { method: 'POST' });
    if (res.ok) await onMutated();
  }

  async function handleDelete() {
    const res = await fetch(`/api/comments/${node.id}`, { method: 'DELETE' });
    if (res.ok) await onMutated();
  }

  async function handleReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    const text = replyBody.trim();
    if (!text) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/videos/${videoId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text, parentId: node.id }),
      });
      if (res.ok) {
        setReplyOpen(false);
        setReplyBody(`@${node.author.handle} `);
        setRepliesExpanded(true);
        await onMutated();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={depth > 0 ? 'relative mt-3 pl-5 sm:pl-7' : ''}>
      {depth > 0 && (
        <div className="absolute top-0 bottom-0 left-1.5 w-px bg-white/10 sm:left-2.5" />
      )}

      <div className="flex items-start gap-3">
        <Link
          href={`/channel/@${node.author.handle}`}
          className="mt-0.5 shrink-0"
        >
          <ChannelAvatar
            name={node.author.name}
            avatarColor={node.author.avatar_color}
            avatarUrl={node.author.avatar_url}
            className="h-8 w-8 text-xs"
          />
        </Link>

        <div className="min-w-0 flex-1">
          {node.is_pinned && (
            <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#9aa3b2]">
              <Pin className="h-3 w-3 text-[#ff3358]" />
              Закреплено автором
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href={`/channel/@${node.author.handle}`}
              className={`font-semibold hover:underline ${
                node.author.is_video_author
                  ? 'rounded-full bg-white/15 px-2 py-0.5 text-white'
                  : 'text-white'
              }`}
            >
              {node.author.name}
            </Link>
            {node.author.is_video_author && (
              <span className="rounded bg-[#ff3358]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#ff6b86]">
                Автор
              </span>
            )}
            <span className="text-[#9aa3b2]">{formatRelativeTime(node.created_at)}</span>
          </div>

          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#f3f5f8]">
            <TimecodeText text={node.body} onSeek={onSeek} />
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#9aa3b2]">
            <button
              type="button"
              onClick={() => void handleLike()}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-white/10 ${
                node.viewer_liked ? 'text-[#ff3358]' : 'hover:text-white'
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              <span>{node.likes_count > 0 ? node.likes_count : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal('login');
                  return;
                }
                setReplyOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-white/10 hover:text-white"
            >
              <Reply className="h-3.5 w-3.5" />
              Ответить
            </button>

            {isVideoOwner && node.parent_id === null && (
              <button
                type="button"
                onClick={() => void handlePin()}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-white/10 ${
                  node.is_pinned ? 'text-[#ff6b86]' : 'hover:text-white'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                {node.is_pinned ? 'Открепить' : 'Закрепить'}
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-red-500/10 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить
              </button>
            )}
          </div>

          {replyOpen && (
            <form onSubmit={handleReplySubmit} className="mt-3 space-y-2">
              <textarea
                rows={2}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Напишите ответ в ветку..."
                className="w-full resize-none rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white outline-none focus:border-[#ff3358]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-xs text-[#9aa3b2] hover:text-white"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#ff3358] px-3 py-1 text-xs font-semibold text-white hover:bg-[#ff4769] disabled:opacity-50"
                >
                  Ответить
                </button>
              </div>
            </form>
          )}

          {node.replies.length > 0 && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setRepliesExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-[#60a5fa] transition hover:bg-[#60a5fa]/10"
              >
                {repliesExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Скрыть ответы ({node.replies.length})
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Показать ответы ({node.replies.length})
                  </>
                )}
              </button>

              {repliesExpanded && (
                <div>
                  {node.replies.map((reply) => (
                    <CommentNode
                      key={reply.id}
                      node={reply}
                      depth={depth + 1}
                      videoId={videoId}
                      videoAuthorId={videoAuthorId}
                      onSeek={onSeek}
                      onMutated={onMutated}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
