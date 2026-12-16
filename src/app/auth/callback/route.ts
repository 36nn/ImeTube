import { NextResponse } from 'next/server';
import { ensureUserProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextRaw = searchParams.get('next') ?? '/';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await ensureUserProfile(supabase, user);
        }
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch (err) {
      console.error('OAuth callback error:', err);
    }
  }

  return NextResponse.redirect(`${origin}/?auth_error=oauth`);
}
