import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function POST(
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
    .select('id, video_id, parent_id, is_pinned, video:videos!video_id ( author_id )')
    .eq('id', id)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: 'Комментарий не найден' }, { status: 404 });
  }

  const videoObj = Array.isArray(row.video) ? row.video[0] : row.video;
  if (!videoObj || videoObj.author_id !== user.id) {
    return NextResponse.json(
      { error: 'Только автор видео может закреплять комментарии' },
      { status: 403 }
    );
  }

  if (row.parent_id !== null) {
    return NextResponse.json(
      { error: 'Можно закреплять только корневые комментарии' },
      { status: 400 }
    );
  }

  const nextPinned = !row.is_pinned;
  await supabase
    .from('comments')
    .update({ is_pinned: false })
    .eq('video_id', row.video_id);

  if (nextPinned) {
    await supabase.from('comments').update({ is_pinned: true }).eq('id', id);
  }

  return NextResponse.json({ is_pinned: nextPinned });
}
