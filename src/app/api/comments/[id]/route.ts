import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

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

  const { data: row } = await supabase
    .from('comments')
    .select('id, author_id, video:videos!video_id ( author_id )')
    .eq('id', id)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: 'Комментарий не найден' }, { status: 404 });
  }

  const videoObj = Array.isArray(row.video) ? row.video[0] : row.video;
  if (row.author_id !== user.id && videoObj?.author_id !== user.id) {
    return NextResponse.json({ error: 'Нет прав на удаление' }, { status: 403 });
  }

  const { error } = await supabase.from('comments').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
