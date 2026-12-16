import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient, createClient } from '@/lib/supabase/server';

const patchProfileSchema = z.object({
  name: z.string().trim().min(2, 'Название канала от 2 символов').max(50).optional(),
  bio: z.string().trim().max(500).optional(),
  avatar_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  avatar_url: z.string().url().nullable().optional(),
  banner_url: z.string().url().nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = patchProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Некорректные данные профиля' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const supabase = await createClient();

    const updatePayload: Record<string, unknown> = {};
    if (d.name !== undefined) updatePayload.name = d.name;
    if (d.bio !== undefined) updatePayload.bio = d.bio;
    if (d.avatar_color !== undefined) updatePayload.avatar_color = d.avatar_color;
    if (d.avatar_url !== undefined) updatePayload.avatar_url = d.avatar_url;
    if (d.banner_url !== undefined) updatePayload.banner_url = d.banner_url;

    const { error } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      user: {
        ...user,
        ...updatePayload,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Не удалось обновить профиль канала' }, { status: 500 });
  }
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
  }

  const supabase = await createClient();

  // Remove channel images and video files in Storage
  const { data: userVideos } = await supabase
    .from('videos')
    .select('id')
    .eq('author_id', user.id);

  const foldersToClear = [
    `channels/${user.id}`,
    ...(userVideos ?? []).map((v) => `videos/${user.id}/${v.id}`),
  ];

  for (const folder of foldersToClear) {
    const { data: files } = await supabase.storage.from('media').list(folder);
    if (files && files.length > 0) {
      await supabase.storage
        .from('media')
        .remove(files.map((f) => `${folder}/${f.name}`));
    }
  }

  // Delete profile (cascades to videos, comments, subscriptions, etc.)
  await supabase.from('profiles').delete().eq('id', user.id);

  // If secret key is configured, also delete auth.users record completely
  const admin = createAdminClient();
  if (admin) {
    await admin.auth.admin.deleteUser(user.id).catch(() => {});
  }

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
