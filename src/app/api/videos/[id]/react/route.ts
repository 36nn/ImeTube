import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

const reactSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Войдите в аккаунт для оценки видео' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = reactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Некорректная оценка' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: video } = await supabase
    .from('videos')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (!video) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 });
  }

  const { data: prevRow } = await supabase
    .from('video_reactions')
    .select('value')
    .eq('user_id', user.id)
    .eq('video_id', id)
    .maybeSingle();

  const prevValue = prevRow ? Number(prevRow.value) : 0;
  const nextValue = parsed.data.value;
  const finalValue = prevValue === nextValue || nextValue === 0 ? 0 : nextValue;

  if (finalValue === 0) {
    await supabase
      .from('video_reactions')
      .delete()
      .eq('user_id', user.id)
      .eq('video_id', id);
  } else {
    await supabase.from('video_reactions').upsert(
      {
        user_id: user.id,
        video_id: id,
        value: finalValue,
      },
      { onConflict: 'user_id,video_id' }
    );
  }

  const { data: counts } = await supabase
    .from('videos')
    .select('likes_count, dislikes_count')
    .eq('id', id)
    .single();

  return NextResponse.json({
    userReaction: finalValue,
    likes_count: Number(counts?.likes_count ?? 0),
    dislikes_count: Number(counts?.dislikes_count ?? 0),
  });
}
