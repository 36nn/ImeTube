import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureUserProfile, generateUniqueHandle } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

const registerSchema = z.object({
  email: z.string().trim().email('Некорректный email'),
  password: z.string().min(6, 'Пароль должен быть не короче 6 символов'),
  name: z.string().trim().min(2, 'Введите название канала (от 2 символов)').max(50),
  handle: z.string().trim().optional(),
});

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'База данных не настроена' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Ошибка валидации' },
        { status: 400 }
      );
    }

    const { email, password, name } = parsed.data;
    const rawHandle = (parsed.data.handle ?? '').replace(/^@/, '').trim().toLowerCase();
    const supabase = await createClient();

    let finalHandle: string;
    if (rawHandle.length > 0) {
      if (!/^[a-z0-9_]{3,24}$/.test(rawHandle)) {
        return NextResponse.json(
          { error: 'Никнейм канала: 3–24 символа (латиница, цифры, _)' },
          { status: 400 }
        );
      }
      const { data: existingHandle } = await supabase
        .from('profiles')
        .select('id')
        .ilike('handle', rawHandle)
        .maybeSingle();
      if (existingHandle) {
        return NextResponse.json({ error: 'Этот никнейм уже занят' }, { status: 409 });
      }
      finalHandle = rawHandle;
    } else {
      finalHandle = await generateUniqueHandle(supabase, name);
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.toLowerCase(),
      password,
      options: {
        data: {
          full_name: name,
          preferred_handle: finalHandle,
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!data.user) {
      return NextResponse.json({ error: 'Не удалось создать пользователя' }, { status: 400 });
    }

    // If email confirmation is required, Supabase returns user without session
    if (!data.session) {
      return NextResponse.json(
        {
          requiresEmailConfirm: true,
          message: 'На вашу почту отправлено письмо для подтверждения регистрации.',
        },
        { status: 201 }
      );
    }

    const profile = await ensureUserProfile(supabase, data.user, {
      name,
      handle: finalHandle,
    });

    return NextResponse.json({ user: profile }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Ошибка сервера при регистрации' }, { status: 500 });
  }
}
