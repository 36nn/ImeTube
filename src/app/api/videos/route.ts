import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { parseChaptersFromDescription } from '@/lib/timecodes';
import { listVideos } from '@/lib/videos';

const createVideoSchema = z.object({
  id: z.string().trim().min(4).max(60),
  title: z.string().trim().min(2, 'Название от 2 символов').max(140),
  description: z.string().max(5000).default(''),
  category: z.string().trim().min(1).max(40).default('Технологии'),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  durationSec: z.number().min(0).max(86400).default(0),
  width: z.number().int().min(0).max(8192).default(0),
  height: z.number().int().min(0).max(8192).default(0),
  videoUrl: z.string().url('Некорректный URL видео'),
  thumbnailUrl: z.string().url().nullable().optional(),
  spriteUrl: z.string().url().nullable().optional(),
  spriteCols: z.number().int().min(1).max(20).default(5),
  spriteRows: z.number().int().min(1).max(20).default(1),
  spriteIntervalSec: z.number().min(0.5).max(300).default(2),
  spriteThumbW: z.number().int().min(40).max(640).default(160),
  spriteThumbH: z.number().int().min(40).max(360).default(90),
  spriteFrameCount: z.number().int().min(0).max(400).default(0),
});

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ videos: [], subscribedChannels: [] });
  }

  const user = await getCurrentUser();
  const { searchParams } = new URL(req.url);

  const category = searchParams.get('category');
  const q = searchParams.get('q');
  const sort = searchParams.get('sort');
  const feed = searchParams.get('feed') ?? 'home';
  const channel = searchParams.get('channel');

  const videos = await listVideos({
    userId: user?.id ?? null,
    category,
    q,
    sort,
    feed,
    channelHandle: channel,
  });

  let subscribedChannels: Array<{
    id: string;
    handle: string;
    name: string;
    avatar_color: string;
    avatar_url: string | null;
  }> = [];

  if (feed === 'subscriptions' && user) {
    const supabase = await createClient();
    const { data: subs } = await supabase
      .from('subscriptions')
      .select(
        'created_at, channel:profiles!channel_id ( id, handle, name, avatar_color, avatar_url )'
      )
      .eq('subscriber_id', user.id)
      .order('created_at', { ascending: false });

    subscribedChannels = (subs ?? [])
      .map((row) => {
        const ch = Array.isArray(row.channel) ? row.channel[0] : row.channel;
        return ch
          ? {
              id: String(ch.id),
              handle: String(ch.handle),
              name: String(ch.name),
              avatar_color: String(ch.avatar_color),
              avatar_url: ch.avatar_url ? String(ch.avatar_url) : null,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  return NextResponse.json({ videos, subscribedChannels });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Войдите в аккаунт для загрузки видео' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createVideoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Некорректные данные видео' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const supabase = await createClient();

    const { error: insertErr } = await supabase.from('videos').insert({
      id: v.id,
      author_id: user.id,
      title: v.title,
      description: v.description,
      category: v.category,
      tags: v.tags,
      status: 'ready',
      duration_sec: v.durationSec,
      width: v.width,
      height: v.height,
      video_url: v.videoUrl,
      hls_url: null,
      thumbnail_url: v.thumbnailUrl ?? null,
      sprite_url: v.spriteUrl ?? null,
      sprite_cols: v.spriteCols,
      sprite_rows: v.spriteRows,
      sprite_interval_sec: v.spriteIntervalSec,
      sprite_thumb_w: v.spriteThumbW,
      sprite_thumb_h: v.spriteThumbH,
      sprite_frame_count: v.spriteFrameCount,
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    const chapters = parseChaptersFromDescription(
      v.description,
      v.durationSec > 0 ? v.durationSec : undefined
    );
    if (chapters.length > 0) {
      await supabase.from('video_chapters').insert(
        chapters.map((ch) => ({
          video_id: v.id,
          start_sec: ch.startSec,
          title: ch.title,
        }))
      );
    }

    return NextResponse.json({ id: v.id, status: 'ready' }, { status: 201 });
  } catch (err) {
    console.error('Create video error:', err);
    return NextResponse.json({ error: 'Не удалось сохранить видео' }, { status: 500 });
  }
}
