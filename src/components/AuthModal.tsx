'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, X } from 'lucide-react';
import { transliterateToHandle } from '@/lib/slugify';
import { createClient } from '@/lib/supabase/client';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export function AuthModal({
  open,
  initialMode,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [handleEdited, setHandleEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleNameChange(value: string) {
    setName(value);
    if (!handleEdited) {
      setHandle(value.trim() ? transliterateToHandle(value) : '');
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const nextPath =
        window.location.pathname + window.location.search || '/';
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (oauthErr) {
        setError(oauthErr.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось запустить вход через Google');
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : {
              email,
              password,
              name,
              handle: handle.replace(/^@/, '').trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Ошибка авторизации');
        return;
      }
      if (data.requiresEmailConfirm) {
        setNotice(
          data.message ??
            'Письмо отправлено! Подтвердите email по ссылке в письме, чтобы войти.'
        );
        return;
      }
      await onSuccess();
    } catch {
      setError('Ошибка соединения с сервером');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#13161d] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <svg
              width="28"
              height="20"
              viewBox="0 0 32 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect width="32" height="24" rx="7" fill="#FF3358" />
              <path d="M13 7.5L21 12L13 16.5V7.5Z" fill="white" />
            </svg>
            <h2 className="text-lg font-semibold text-white">
              {mode === 'login' ? 'Вход в ImeTube' : 'Создать канал'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9aa3b2] hover:bg-white/10 hover:text-white"
            aria-label="Закрыть"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Google OAuth Button */}
        <button
          type="button"
          onClick={() => void handleGoogleLogin()}
          disabled={googleLoading || submitting}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0b0c10] transition hover:bg-white/90 disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {googleLoading ? 'Переход в Google...' : 'Войти через Google'}
        </button>

        <div className="my-4 flex items-center gap-3 text-xs text-[#9aa3b2]">
          <div className="h-px flex-1 bg-white/10" />
          <span>или по email</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <div className="mb-4 flex rounded-xl bg-[#0b0c10] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 rounded-lg py-1.5 text-sm font-medium transition ${
              mode === 'login' ? 'bg-[#1b1f2a] text-white' : 'text-[#9aa3b2] hover:text-white'
            }`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 rounded-lg py-1.5 text-sm font-medium transition ${
              mode === 'register' ? 'bg-[#1b1f2a] text-white' : 'text-[#9aa3b2] hover:text-white'
            }`}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">
                  Название канала
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Например: ТехноВзгляд"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">
                  Никнейм канала
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-[#0b0c10] focus-within:border-[#ff3358]">
                  <span className="pl-3.5 pr-1 font-mono text-sm text-[#9aa3b2]">@</span>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => {
                      setHandleEdited(true);
                      setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                    }}
                    placeholder="tehnovzglyad"
                    maxLength={24}
                    className="w-full bg-transparent py-2.5 pr-3.5 text-sm text-white outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#9aa3b2]">
                  Короткая ссылка на канал (/channel/@{handle || 'nik'}) и упоминания в комментариях.
                </p>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.ru"
              className="w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#ff3358]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9aa3b2]">Пароль</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full rounded-xl border border-white/10 bg-[#0b0c10] py-2.5 pr-10 pl-3.5 text-sm text-white outline-none focus:border-[#ff3358]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[#9aa3b2] hover:text-white"
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="w-full rounded-xl bg-[#ff3358] py-2.5 text-sm font-semibold text-white transition hover:bg-[#ff4769] disabled:opacity-50"
          >
            {submitting
              ? 'Подождите...'
              : mode === 'login'
                ? 'Войти'
                : 'Создать аккаунт'}
          </button>
        </form>
      </div>
    </div>
  );
}
