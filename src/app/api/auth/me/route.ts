import { NextResponse } from 'next/server';
import { getCurrentUser, getGuestHiddenFilters } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      user: null,
      subscriptionsCount: 0,
      hiddenCount: 0,
    });
  }

  const user = await getCurrentUser();
  const supabase = await createClient();

  let subscriptionsCount = 0;
  let hiddenCount = 0;

  if (user) {
    const [subRes, filterRes] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('*', { count: 'exact', head: true })
        .eq('subscriber_id', user.id),
      supabase
        .from('feed_filters')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ]);
    subscriptionsCount = subRes.count ?? 0;
    hiddenCount = filterRes.count ?? 0;
  } else {
    const guest = await getGuestHiddenFilters();
    hiddenCount = guest.videos.length + guest.channels.length;
  }

  return NextResponse.json({
    user,
    subscriptionsCount,
    hiddenCount,
  });
}
