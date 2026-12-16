import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getCurrentUser,
  getGuestHiddenFilters,
  setGuestHiddenFiltersCookie,
} from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

const filterSchema = z.object({
  targetType: z.enum(['video', 'channel']),
  targetId: z.string().trim().min(1),
  reason: z.string().trim().max(60).optional(),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ hiddenVideos: [], hiddenChannels: [] });
  }

  const user = await getCurrentUser();
  const supabase = await createClient();

  let videoIds: string[] = [];
  let channelIds: string[] = [];

  if (user) {
    const { data: rows } = await supabase
      .from('feed_filters')
      .select('target_type, target_id, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    for (const r of rows ?? []) {
      if (r.target_type === 'video') videoIds.push(String(r.target_id));
      if (r.target_type === 'channel') channelIds.push(String(r.target_id));
    }
  } else {
    const guest = await getGuestHiddenFilters();
    videoIds = guest.videos;
    channelIds = guest.channels;
  }

  let hiddenVideos: Array<{
    target_id: string;
    title: string;
    thumbnail_url: string | null;
    author_name: string;
    author_handle: string;
  }> = [];

  if (videoIds.length > 0) {
    const { data: vRows } = await supabase
      .from('videos')
      .select(
        'id, title, thumbnail_url, author:profiles!author_id ( name, handle )'
      )
      .in('id', videoIds);

    hiddenVideos = (vRows ?? []).map((v) => {
      const author = Array.isArray(v.author) ? v.author[0] : v.author;
      return {
        target_id: String(v.id),
        title: String(v.title),
        thumbnail_url: v.thumbnail_url ? String(v.thumbnail_url) : null,
        author_name: author?.name ? String(author.name) : 'Канал',
        author_handle: author?.handle ? String(author.handle) : 'channel',
      };
    });
  }

  let hiddenChannels: Array<{
    target_id: string;
    name: string;
    handle: string;
    avatar_color: string;
    avatar_url: string | null;
  }> = [];

  if (channelIds.length > 0) {
    const { data: cRows } = await supabase
      .from('profiles')
      .select('id, name, handle, avatar_color, avatar_url')
      .in('id', channelIds);

    hiddenChannels = (cRows ?? []).map((c) => ({
      target_id: String(c.id),
      name: String(c.name),
      handle: String(c.handle),
      avatar_color: String(c.avatar_color),
      avatar_url: c.avatar_url ? String(c.avatar_url) : null,
    }));
  }

  return NextResponse.json({ hiddenVideos, hiddenChannels });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = filterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Некорректный фильтр' }, { status: 400 });
  }

  const { targetType, targetId, reason } = parsed.data;
  const user = await getCurrentUser();

  if (user) {
    const supabase = await createClient();
    const defaultReason = targetType === 'channel' ? 'hide_channel' : 'not_interested';
    await supabase.from('feed_filters').upsert(
      {
        user_id: user.id,
        target_type: targetType,
        target_id: targetId,
        reason: reason ?? defaultReason,
      },
      { onConflict: 'user_id,target_type,target_id' }
    );
    return NextResponse.json({ ok: true });
  }

  const guest = await getGuestHiddenFilters();
  if (targetType === 'video' && !guest.videos.includes(targetId)) {
    guest.videos.push(targetId);
  }
  if (targetType === 'channel' && !guest.channels.includes(targetId)) {
    guest.channels.push(targetId);
  }
  const res = NextResponse.json({ ok: true });
  setGuestHiddenFiltersCookie(res, guest);
  return res;
}

export async function DELETE(req: NextRequest) {
  const body = await req.json();
  const parsed = filterSchema.pick({ targetType: true, targetId: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }

  const { targetType, targetId } = parsed.data;
  const user = await getCurrentUser();

  if (user) {
    const supabase = await createClient();
    await supabase
      .from('feed_filters')
      .delete()
      .eq('user_id', user.id)
      .eq('target_type', targetType)
      .eq('target_id', targetId);
    return NextResponse.json({ ok: true });
  }

  const guest = await getGuestHiddenFilters();
  if (targetType === 'video') {
    guest.videos = guest.videos.filter((id) => id !== targetId);
  } else {
    guest.channels = guest.channels.filter((id) => id !== targetId);
  }
  const res = NextResponse.json({ ok: true });
  setGuestHiddenFiltersCookie(res, guest);
  return res;
}
