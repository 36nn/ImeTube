import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Войдите в аккаунт' }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { data: comment } = await supabase
    .from('comments')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (!comment) {
    return NextResponse.json({ error: 'Комментарий не найден' }, { status: 404 });
  }

  const { data: existing } = await supabase
    .from('comment_likes')
    .select('comment_id')
    .eq('user_id', user.id)
    .eq('comment_id', id)
    .maybeSingle();

  if (existing) {
    await supabase
      .from('comment_likes')
      .delete()
      .eq('user_id', user.id)
      .eq('comment_id', id);
  } else {
    await supabase.from('comment_likes').insert({
      user_id: user.id,
      comment_id: id,
    });
  }

  const { data: updated } = await supabase
    .from('comments')
    .select('likes_count')
    .eq('id', id)
    .single();

  return NextResponse.json({
    liked: !existing,
    likes_count: Number(updated?.likes_count ?? 0),
  });
}
