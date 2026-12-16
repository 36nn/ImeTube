import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
  }

  const supabase = await createClient();
  await supabase.from('watch_history').delete().eq('user_id', user.id);
  return NextResponse.json({ ok: true });
}
