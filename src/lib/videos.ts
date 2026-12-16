import { getGuestHiddenFilters } from './auth';
import { isSupabaseConfigured } from './supabase/config';
import { createClient } from './supabase/server';

export interface ChannelSummary {
  id: string;
  handle: string;
  name: string;
  avatar_color: string;
  avatar_url: string | null;
  bio?: string;
  subscribers_count?: number;
}

export interface VideoChapterDTO {
  id: number;
  start_sec: number;
  title: string;
}

export interface VideoDTO {
  id: string;
  author_id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  status: 'processing' | 'ready' | 'failed';
  duration_sec: number;
  width: number;
  height: number;
  video_url: string;
  hls_url: string | null;
  thumbnail_url: string | null;
  sprite_url: string | null;
  sprite_cols: number;
  sprite_rows: number;
  sprite_interval_sec: number;
  sprite_thumb_w: number;
  sprite_thumb_h: number;
  sprite_frame_count: number;
  views_count: number;
  likes_count: number;
  dislikes_count: number;
  created_at: number;
  author: ChannelSummary;
  last_position_sec?: number;
  watched_at?: number;
}

export interface CommentNodeDTO {
  id: string;
  video_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  is_pinned: boolean;
  likes_count: number;
  viewer_liked: boolean;
  created_at: number;
  author: {
    id: string;
    handle: string;
    name: string;
    avatar_color: string;
    avatar_url: string | null;
    is_video_author: boolean;
  };
  replies: CommentNodeDTO[];
}

interface RawProfileJoin {
  id: string;
  handle: string;
  name: string;
  avatar_color: string;
  avatar_url: string | null;
}

interface RawVideoRow {
  id: string;
  author_id: string;
  title: string;
  description: string;
  category: string;
  tags: string[] | null;
  status: 'processing' | 'ready' | 'failed';
  duration_sec: number;
  width: number;
  height: number;
  video_url: string;
  hls_url: string | null;
  thumbnail_url: string | null;
  sprite_url: string | null;
  sprite_cols: number;
  sprite_rows: number;
  sprite_interval_sec: number;
  sprite_thumb_w: number;
  sprite_thumb_h: number;
  sprite_frame_count: number;
  views_count: number;
  likes_count: number;
  dislikes_count: number;
  created_at: string;
  author: RawProfileJoin | RawProfileJoin[] | null;
}

function unwrapAuthor(author: RawProfileJoin | RawProfileJoin[] | null): RawProfileJoin {
  const obj = Array.isArray(author) ? author[0] : author;
  return (
    obj ?? {
      id: '',
      handle: 'channel',
      name: 'Канал',
      avatar_color: '#ff3358',
      avatar_url: null,
    }
  );
}

export function mapVideoRow(
  row: RawVideoRow,
  history?: { last_position_sec: number; watched_at: number }
): VideoDTO {
  const author = unwrapAuthor(row.author);
  return {
    id: row.id,
    author_id: row.author_id,
    title: row.title,
    description: row.description,
    category: row.category,
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: row.status,
    duration_sec: Number(row.duration_sec),
    width: Number(row.width),
    height: Number(row.height),
    video_url: row.video_url,
    hls_url: row.hls_url ?? null,
    thumbnail_url: row.thumbnail_url ?? null,
    sprite_url: row.sprite_url ?? null,
    sprite_cols: Number(row.sprite_cols),
    sprite_rows: Number(row.sprite_rows),
    sprite_interval_sec: Number(row.sprite_interval_sec),
    sprite_thumb_w: Number(row.sprite_thumb_w),
    sprite_thumb_h: Number(row.sprite_thumb_h),
    sprite_frame_count: Number(row.sprite_frame_count),
    views_count: Number(row.views_count),
    likes_count: Number(row.likes_count),
    dislikes_count: Number(row.dislikes_count),
    created_at: new Date(row.created_at).getTime(),
    author: {
      id: row.author_id,
      handle: author.handle,
      name: author.name,
      avatar_color: author.avatar_color,
      avatar_url: author.avatar_url ?? null,
    },
    ...(history
      ? {
          last_position_sec: history.last_position_sec,
          watched_at: history.watched_at,
        }
      : {}),
  };
}

const VIDEO_SELECT = `
  id, author_id, title, description, category, tags, status,
  duration_sec, width, height, video_url, hls_url, thumbnail_url, sprite_url,
  sprite_cols, sprite_rows, sprite_interval_sec, sprite_thumb_w, sprite_thumb_h, sprite_frame_count,
  views_count, likes_count, dislikes_count, created_at,
  author:profiles!author_id ( id, handle, name, avatar_color, avatar_url )
`;

export async function listVideos(options: {
  userId: string | null;
  category?: string | null;
  q?: string | null;
  sort?: string | null;
  feed?: string | null;
  channelHandle?: string | null;
  excludeVideoId?: string | null;
  limit?: number;
}): Promise<VideoDTO[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createClient();
  const {
    userId,
    category,
    q,
    sort = 'recommended',
    feed = 'home',
    channelHandle,
    excludeVideoId,
    limit = 60,
  } = options;

  let query = supabase.from('videos').select(VIDEO_SELECT);

  if (feed === 'mine') {
    if (!userId) return [];
    query = query.eq('author_id', userId);
  } else {
    query = query.eq('status', 'ready');
  }

  let historyMap = new Map<string, { last_position_sec: number; watched_at: number }>();

  if (feed === 'subscriptions') {
    if (!userId) return [];
    const { data: subs } = await supabase
      .from('subscriptions')
      .select('channel_id')
      .eq('subscriber_id', userId);
    const channelIds = (subs ?? []).map((s) => String(s.channel_id));
    if (channelIds.length === 0) return [];
    query = query.in('author_id', channelIds);
  } else if (feed === 'history') {
    if (!userId) return [];
    const { data: histRows } = await supabase
      .from('watch_history')
      .select('video_id, last_position_sec, watched_at')
      .eq('user_id', userId)
      .order('watched_at', { ascending: false })
      .limit(limit);
    const ids = (histRows ?? []).map((r) => String(r.video_id));
    if (ids.length === 0) return [];
    for (const r of histRows ?? []) {
      historyMap.set(String(r.video_id), {
        last_position_sec: Number(r.last_position_sec),
        watched_at: new Date(String(r.watched_at)).getTime(),
      });
    }
    query = query.in('id', ids);
  } else if (feed === 'liked') {
    if (!userId) return [];
    const { data: reactRows } = await supabase
      .from('video_reactions')
      .select('video_id, created_at')
      .eq('user_id', userId)
      .eq('value', 1)
      .order('created_at', { ascending: false })
      .limit(limit);
    const ids = (reactRows ?? []).map((r) => String(r.video_id));
    if (ids.length === 0) return [];
    query = query.in('id', ids);
  }

  if (channelHandle) {
    const { data: chan } = await supabase
      .from('profiles')
      .select('id')
      .eq('handle', channelHandle)
      .maybeSingle();
    if (!chan) return [];
    query = query.eq('author_id', chan.id);
  }

  if (excludeVideoId) {
    query = query.neq('id', excludeVideoId);
  }

  if (category && category !== 'Все') {
    query = query.eq('category', category);
  }

  const { data: rows, error } = await query
    .order('created_at', { ascending: false })
    .limit(Math.max(limit, 80));

  if (error || !rows) return [];

  // Load feed filters for home/search
  const hiddenVideoIds = new Set<string>();
  const hiddenChannelIds = new Set<string>();

  if (feed === 'home' || feed === 'search' || !feed) {
    if (userId) {
      const { data: filterRows } = await supabase
        .from('feed_filters')
        .select('target_type, target_id')
        .eq('user_id', userId);
      for (const f of filterRows ?? []) {
        if (f.target_type === 'video') hiddenVideoIds.add(String(f.target_id));
        if (f.target_type === 'channel') hiddenChannelIds.add(String(f.target_id));
      }
    } else {
      const guest = await getGuestHiddenFilters();
      for (const id of guest.videos) hiddenVideoIds.add(id);
      for (const id of guest.channels) hiddenChannelIds.add(id);
    }
  }

  // Merge user's watch progress for non-history feeds
  if (userId && feed !== 'history' && rows.length > 0) {
    const videoIds = rows.map((r) => String(r.id));
    const { data: histRows } = await supabase
      .from('watch_history')
      .select('video_id, last_position_sec, watched_at')
      .eq('user_id', userId)
      .in('video_id', videoIds);
    historyMap = new Map();
    for (const r of histRows ?? []) {
      historyMap.set(String(r.video_id), {
        last_position_sec: Number(r.last_position_sec),
        watched_at: new Date(String(r.watched_at)).getTime(),
      });
    }
  }

  let list = (rows as unknown as RawVideoRow[]).map((r) =>
    mapVideoRow(r, historyMap.get(String(r.id)))
  );

  if (hiddenVideoIds.size > 0 || hiddenChannelIds.size > 0) {
    list = list.filter(
      (v) => !hiddenVideoIds.has(v.id) && !hiddenChannelIds.has(v.author_id)
    );
  }

  if (q && q.trim()) {
    const term = q.trim().toLowerCase();
    list = list.filter(
      (v) =>
        v.title.toLowerCase().includes(term) ||
        v.description.toLowerCase().includes(term) ||
        v.tags.some((t) => t.toLowerCase().includes(term)) ||
        v.author.name.toLowerCase().includes(term) ||
        v.author.handle.toLowerCase().includes(term)
    );
  }

  if (feed === 'history') {
    list.sort((a, b) => (b.watched_at ?? 0) - (a.watched_at ?? 0));
  } else if (feed === 'subscriptions' || sort === 'newest') {
    list.sort((a, b) => b.created_at - a.created_at);
  } else if (sort === 'popular') {
    list.sort((a, b) => {
      if (b.views_count !== a.views_count) return b.views_count - a.views_count;
      if (b.likes_count !== a.likes_count) return b.likes_count - a.likes_count;
      return b.created_at - a.created_at;
    });
  } else {
    list.sort((a, b) => {
      const scoreA = a.views_count + a.likes_count * 12;
      const scoreB = b.views_count + b.likes_count * 12;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.created_at - a.created_at;
    });
  }

  return list.slice(0, limit);
}

export async function getVideoById(
  videoId: string,
  userId: string | null
): Promise<{
  video: VideoDTO;
  chapters: VideoChapterDTO[];
  isSubscribed: boolean;
  subscribersCount: number;
  userReaction: -1 | 0 | 1;
  lastPositionSec: number;
} | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();

  const { data: row, error } = await supabase
    .from('videos')
    .select(VIDEO_SELECT)
    .eq('id', videoId)
    .maybeSingle();

  if (error || !row) return null;
  const typedRow = row as unknown as RawVideoRow;

  const [{ data: chapters }, { count: subCount }] = await Promise.all([
    supabase
      .from('video_chapters')
      .select('id, start_sec, title')
      .eq('video_id', videoId)
      .order('start_sec', { ascending: true }),
    supabase
      .from('subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('channel_id', typedRow.author_id),
  ]);

  let isSubscribed = false;
  let userReaction: -1 | 0 | 1 = 0;
  let lastPositionSec = 0;

  if (userId) {
    const [subRes, reactRes, histRes] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('channel_id')
        .eq('subscriber_id', userId)
        .eq('channel_id', typedRow.author_id)
        .maybeSingle(),
      supabase
        .from('video_reactions')
        .select('value')
        .eq('user_id', userId)
        .eq('video_id', videoId)
        .maybeSingle(),
      supabase
        .from('watch_history')
        .select('last_position_sec')
        .eq('user_id', userId)
        .eq('video_id', videoId)
        .maybeSingle(),
    ]);
    isSubscribed = Boolean(subRes.data);
    userReaction = reactRes.data ? (Number(reactRes.data.value) as -1 | 1) : 0;
    lastPositionSec = histRes.data ? Number(histRes.data.last_position_sec) : 0;
  }

  return {
    video: mapVideoRow(typedRow),
    chapters: (chapters ?? []).map((c) => ({
      id: Number(c.id),
      start_sec: Number(c.start_sec),
      title: String(c.title),
    })),
    isSubscribed,
    subscribersCount: subCount ?? 0,
    userReaction,
    lastPositionSec,
  };
}

export async function getCommentTree(
  videoId: string,
  videoAuthorId: string,
  viewerId: string | null,
  sort: 'popular' | 'newest' = 'popular'
): Promise<CommentNodeDTO[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();

  const { data: rows, error } = await supabase
    .from('comments')
    .select(
      `
      id, video_id, author_id, parent_id, body, is_pinned, likes_count, created_at,
      author:profiles!author_id ( id, handle, name, avatar_color, avatar_url )
    `
    )
    .eq('video_id', videoId)
    .order('created_at', { ascending: true });

  if (error || !rows) return [];

  const likedSet = new Set<string>();
  if (viewerId && rows.length > 0) {
    const commentIds = rows.map((r) => String(r.id));
    const { data: likedRows } = await supabase
      .from('comment_likes')
      .select('comment_id')
      .eq('user_id', viewerId)
      .in('comment_id', commentIds);
    for (const r of likedRows ?? []) likedSet.add(String(r.comment_id));
  }

  const byId = new Map<string, CommentNodeDTO>();
  const roots: CommentNodeDTO[] = [];

  for (const r of rows as unknown as Array<{
    id: string;
    video_id: string;
    author_id: string;
    parent_id: string | null;
    body: string;
    is_pinned: boolean;
    likes_count: number;
    created_at: string;
    author: RawProfileJoin | RawProfileJoin[] | null;
  }>) {
    const author = unwrapAuthor(r.author);
    byId.set(r.id, {
      id: r.id,
      video_id: r.video_id,
      author_id: r.author_id,
      parent_id: r.parent_id,
      body: r.body,
      is_pinned: Boolean(r.is_pinned),
      likes_count: Number(r.likes_count),
      viewer_liked: likedSet.has(r.id),
      created_at: new Date(r.created_at).getTime(),
      author: {
        id: r.author_id,
        handle: author.handle,
        name: author.name,
        avatar_color: author.avatar_color,
        avatar_url: author.avatar_url ?? null,
        is_video_author: r.author_id === videoAuthorId,
      },
      replies: [],
    });
  }

  for (const node of byId.values()) {
    if (node.parent_id && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  function countDescendants(node: CommentNodeDTO): number {
    let total = node.replies.length;
    for (const child of node.replies) {
      total += countDescendants(child);
    }
    return total;
  }

  roots.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    if (sort === 'newest') return b.created_at - a.created_at;
    const scoreA = a.likes_count + countDescendants(a) * 2;
    const scoreB = b.likes_count + countDescendants(b) * 2;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.created_at - a.created_at;
  });

  return roots;
}
