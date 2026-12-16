import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();

  const { data: viewsCount, error } = await supabase.rpc('increment_video_view', {
    p_video_id: id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const user = await getCurrentUser();
  if (user) {
    await supabase.from('watch_history').upsert(
      {
        user_id: user.id,
        video_id: id,
        watched_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,video_id' }
    );
  }

  return NextResponse.json({ views_count: Number(viewsCount ?? 0) });
}
