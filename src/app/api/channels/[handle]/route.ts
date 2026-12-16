import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, getGuestHiddenFilters } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { listVideos } from '@/lib/videos';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ handle: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'База не настроена' }, { status: 503 });
  }

  const { handle } = await context.params;
  const cleanHandle = decodeURIComponent(handle).replace(/^@/, '');
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: channel } = await supabase
    .from('profiles')
    .select('id, handle, name, avatar_color, avatar_url, banner_url, bio, created_at')
    .eq('handle', cleanHandle)
    .maybeSingle();

  if (!channel) {
    return NextResponse.json({ error: 'Канал не найден' }, { status: 404 });
  }

  const [{ count: subCount }, { data: viewRows }, videos] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('channel_id', channel.id),
    supabase
      .from('videos')
      .select('views_count')
      .eq('author_id', channel.id)
      .eq('status', 'ready'),
    listVideos({
      userId: user?.id ?? null,
      feed: 'channel',
      channelHandle: channel.handle,
      sort: 'newest',
    }),
  ]);

  const totalViews = (viewRows ?? []).reduce(
    (sum, r) => sum + Number(r.views_count ?? 0),
    0
  );

  let isSubscribed = false;
  let isHidden = false;

  if (user) {
    const [subRes, filterRes] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('channel_id')
        .eq('subscriber_id', user.id)
        .eq('channel_id', channel.id)
        .maybeSingle(),
      supabase
        .from('feed_filters')
        .select('id')
        .eq('user_id', user.id)
        .eq('target_type', 'channel')
        .eq('target_id', channel.id)
        .maybeSingle(),
    ]);
    isSubscribed = Boolean(subRes.data);
    isHidden = Boolean(filterRes.data);
  } else {
    const guest = await getGuestHiddenFilters();
    isHidden = guest.channels.includes(channel.id);
  }

  return NextResponse.json({
    channel: {
      id: channel.id,
      handle: channel.handle,
      name: channel.name,
      avatar_color: channel.avatar_color,
      avatar_url: channel.avatar_url ?? null,
      banner_url: channel.banner_url ?? null,
      bio: channel.bio ?? '',
      subscribers_count: subCount ?? 0,
      total_views: totalViews,
      created_at: new Date(channel.created_at).getTime(),
    },
    isSubscribed,
    isHidden,
    videos,
  });
}
