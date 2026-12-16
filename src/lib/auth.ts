import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { AVATAR_COLORS } from './format';
import { transliterateToHandle } from './slugify';
import { isSupabaseConfigured } from './supabase/config';
import { createClient } from './supabase/server';

export const GUEST_FILTERS_COOKIE = 'imetube_hidden';

export interface AuthUser {
  id: string;
  email: string;
  handle: string;
  name: string;
  avatar_color: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string;
  created_at: number;
}

export interface GuestHiddenFilters {
  videos: string[];
  channels: string[];
}

interface ProfileRow {
  id: string;
  handle: string;
  name: string;
  avatar_color: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string;
  created_at: string;
}

function mapProfile(row: ProfileRow, email: string): AuthUser {
  return {
    id: row.id,
    email,
    handle: row.handle,
    name: row.name,
    avatar_color: row.avatar_color,
    avatar_url: row.avatar_url ?? null,
    banner_url: row.banner_url ?? null,
    bio: row.bio ?? '',
    created_at: new Date(row.created_at).getTime(),
  };
}

export async function generateUniqueHandle(
  supabase: SupabaseClient,
  baseSource: string
): Promise<string> {
  const base = transliterateToHandle(baseSource);
  let candidate = base;
  let suffix = 1;
  while (true) {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .ilike('handle', candidate)
      .maybeSingle();
    if (!data) return candidate;
    const s = String(++suffix);
    candidate = `${base.slice(0, 24 - s.length)}${s}`;
  }
}

export async function ensureUserProfile(
  supabase: SupabaseClient,
  authUser: User,
  preferred?: { name?: string; handle?: string }
): Promise<AuthUser> {
  const { data: existing } = await supabase
    .from('profiles')
    .select('id, handle, name, avatar_color, avatar_url, banner_url, bio, created_at')
    .eq('id', authUser.id)
    .maybeSingle();

  if (existing) {
    return mapProfile(existing as ProfileRow, authUser.email ?? '');
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    preferred?.name?.trim() ||
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (authUser.email ? authUser.email.split('@')[0] : 'Канал');

  const name = rawName.slice(0, 50);
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;

  const handle = preferred?.handle?.trim()
    ? preferred.handle.trim().toLowerCase()
    : await generateUniqueHandle(supabase, name);

  const colorIdx =
    authUser.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AVATAR_COLORS.length;
  const avatarColor = AVATAR_COLORS[colorIdx];

  const { data: inserted, error } = await supabase
    .from('profiles')
    .insert({
      id: authUser.id,
      handle,
      name,
      avatar_color: avatarColor,
      avatar_url: avatarUrl,
      banner_url: null,
      bio: '',
    })
    .select('id, handle, name, avatar_color, avatar_url, banner_url, bio, created_at')
    .single();

  if (error || !inserted) {
    throw new Error(error?.message ?? 'Не удалось создать профиль канала');
  }

  return mapProfile(inserted as ProfileRow, authUser.email ?? '');
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return await ensureUserProfile(supabase, user);
  } catch {
    return null;
  }
}

export async function getGuestHiddenFilters(): Promise<GuestHiddenFilters> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GUEST_FILTERS_COOKIE)?.value;
  if (!raw) return { videos: [], channels: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<GuestHiddenFilters>;
    return {
      videos: Array.isArray(parsed.videos) ? parsed.videos.map(String) : [],
      channels: Array.isArray(parsed.channels) ? parsed.channels.map(String) : [],
    };
  } catch {
    return { videos: [], channels: [] };
  }
}

export function setGuestHiddenFiltersCookie(
  res: NextResponse,
  filters: GuestHiddenFilters
): void {
  res.cookies.set(GUEST_FILTERS_COOKIE, JSON.stringify(filters), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 24 * 60 * 60,
  });
}
