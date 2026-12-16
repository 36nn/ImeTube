import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

const progressSchema = z.object({
  positionSec: z.number().min(0).max(86400),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: true, guest: true });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = progressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid position' }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.from('watch_history').upsert(
    {
      user_id: user.id,
      video_id: id,
      last_position_sec: parsed.data.positionSec,
      watched_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,video_id' }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
