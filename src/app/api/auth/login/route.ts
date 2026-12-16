import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureUserProfile } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

const loginSchema = z.object({
  email: z.string().trim().email('Некорректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'База данных не настроена' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Неверные данные' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return NextResponse.json({ error: 'Неверный email или пароль' }, { status: 401 });
    }

    const profile = await ensureUserProfile(supabase, data.user);
    return NextResponse.json({ user: profile });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Ошибка входа' }, { status: 500 });
  }
}
