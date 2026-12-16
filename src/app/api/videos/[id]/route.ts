import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { parseChaptersFromDescription } from '@/lib/timecodes';
import { getVideoById, listVideos } from '@/lib/videos';

const patchSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().max(5000).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();

  const detail = await getVideoById(id, user?.id ?? null);
  if (!detail) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }

  const related = await listVideos({
    userId: user?.id ?? null,
    sort: 'recommended',
    feed: 'home',
    excludeVideoId: id,
    limit: 12,
  });

  return NextResponse.json({
    ...detail,
    related,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('videos')
    .select('id, author_id, duration_sec')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }
  if (existing.author_id !== user.id) {
    return NextResponse.json({ error: 'Нет прав на редактирование' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Ошибка валидации' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const updateFields: Record<string, unknown> = {};
  if (data.title !== undefined) updateFields.title = data.title;
  if (data.category !== undefined) updateFields.category = data.category;
  if (data.tags !== undefined) updateFields.tags = data.tags;
  if (data.description !== undefined) updateFields.description = data.description;

  if (Object.keys(updateFields).length > 0) {
    const { error } = await supabase.from('videos').update(updateFields).eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  if (data.description !== undefined) {
    await supabase.from('video_chapters').delete().eq('video_id', id);
    const chapters = parseChaptersFromDescription(
      data.description,
      Number(existing.duration_sec) > 0 ? Number(existing.duration_sec) : undefined
    );
    if (chapters.length > 0) {
      await supabase.from('video_chapters').insert(
        chapters.map((ch) => ({
          video_id: id,
          start_sec: ch.startSec,
          title: ch.title,
        }))
      );
    }
  }

  const updated = await getVideoById(id, user.id);
  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('videos')
    .select('id, author_id')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }
  if (existing.author_id !== user.id) {
    return NextResponse.json({ error: 'Нет прав на удаление' }, { status: 403 });
  }

  // Delete storage files for this video
  const folder = `videos/${user.id}/${id}`;
  const { data: files } = await supabase.storage.from('media').list(folder);
  if (files && files.length > 0) {
    await supabase.storage
      .from('media')
      .remove(files.map((f) => `${folder}/${f.name}`));
  }

  const { error } = await supabase.from('videos').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
