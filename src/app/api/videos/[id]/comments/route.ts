import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getCommentTree } from '@/lib/videos';

const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Комментарий не может быть пустым').max(2000),
  parentId: z.string().trim().min(1).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sortParam = new URL(req.url).searchParams.get('sort');
  const sort = sortParam === 'newest' ? 'newest' : 'popular';

  const supabase = await createClient();
  const { data: video } = await supabase
    .from('videos')
    .select('id, author_id')
    .eq('id', id)
    .maybeSingle();

  if (!video) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }

  const user = await getCurrentUser();
  const comments = await getCommentTree(id, String(video.author_id), user?.id ?? null, sort);
  const { count } = await supabase
    .from('comments')
    .select('*', { count: 'exact', head: true })
    .eq('video_id', id);

  return NextResponse.json({
    comments,
    totalCount: count ?? 0,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Войдите в аккаунт, чтобы оставлять комментарии' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const { data: video } = await supabase
    .from('videos')
    .select('id, author_id')
    .eq('id', id)
    .maybeSingle();

  if (!video) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }

  const json = await req.json();
  const parsed = createCommentSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Некорректный комментарий' },
      { status: 400 }
    );
  }

  const parentId = parsed.data.parentId ?? null;
  if (parentId) {
    const { data: parentRow } = await supabase
      .from('comments')
      .select('id, video_id')
      .eq('id', parentId)
      .maybeSingle();
    if (!parentRow || parentRow.video_id !== id) {
      return NextResponse.json({ error: 'Родительский комментарий не найден' }, { status: 404 });
    }
  }

  const commentId = `cmt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const nowIso = new Date().toISOString();

  const { error } = await supabase.from('comments').insert({
    id: commentId,
    video_id: id,
    author_id: user.id,
    parent_id: parentId,
    body: parsed.data.body,
    is_pinned: false,
    likes_count: 0,
    created_at: nowIso,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      comment: {
        id: commentId,
        video_id: id,
        author_id: user.id,
        parent_id: parentId,
        body: parsed.data.body,
        is_pinned: false,
        likes_count: 0,
        viewer_liked: false,
        created_at: new Date(nowIso).getTime(),
        author: {
          id: user.id,
          handle: user.handle,
          name: user.name,
          avatar_color: user.avatar_color,
          avatar_url: user.avatar_url ?? null,
          is_video_author: user.id === video.author_id,
        },
        replies: [],
      },
    },
    { status: 201 }
  );
}
