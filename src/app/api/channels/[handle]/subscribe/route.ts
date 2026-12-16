import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ handle: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Войдите в аккаунт для подписки' }, { status: 401 });
  }

  const { handle } = await context.params;
  const cleanHandle = decodeURIComponent(handle).replace(/^@/, '');
  const supabase = await createClient();

  const { data: channel } = await supabase
    .from('profiles')
    .select('id')
    .eq('handle', cleanHandle)
    .maybeSingle();

  if (!channel) {
    return NextResponse.json({ error: 'Канал не найден' }, { status: 404 });
  }

  if (channel.id === user.id) {
    return NextResponse.json({ error: 'Нельзя подписаться на свой канал' }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('channel_id')
    .eq('subscriber_id', user.id)
    .eq('channel_id', channel.id)
    .maybeSingle();

  if (existing) {
    await supabase
      .from('subscriptions')
      .delete()
      .eq('subscriber_id', user.id)
      .eq('channel_id', channel.id);
  } else {
    await supabase.from('subscriptions').insert({
      subscriber_id: user.id,
      channel_id: channel.id,
    });
  }

  const { count } = await supabase
    .from('subscriptions')
    .select('*', { count: 'exact', head: true })
    .eq('channel_id', channel.id);

  return NextResponse.json({
    isSubscribed: !existing,
    subscribers_count: count ?? 0,
  });
}
