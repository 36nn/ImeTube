'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Clapperboard,
  EyeOff,
  Flame,
  History,
  Home,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  ThumbsUp,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { ChannelAvatar } from './ChannelAvatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, hiddenCount, openAuthModal, logout } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const [userMenuPath, setUserMenuPath] = useState<string | null>(null);
  const mobileMenuOpen = mobileMenuPath === pathname;
  const userMenuOpen = userMenuPath === pathname;
  const setMobileMenuOpen = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === 'function' ? val(mobileMenuOpen) : val;
    setMobileMenuPath(next ? pathname : null);
  };
  const setUserMenuOpen = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === 'function' ? val(userMenuOpen) : val;
    setUserMenuPath(next ? pathname : null);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push('/');
      return;
    }
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  const navItems = [
    { href: '/', label: 'Главная', icon: Home },
    { href: '/subscriptions', label: 'Подписки', icon: Users },
    { href: '/history', label: 'История', icon: History },
    { href: '/liked', label: 'Понравившиеся', icon: ThumbsUp },
    {
      href: '/filters',
      label: 'Скрытое и фильтры',
      icon: EyeOff,
      badge: hiddenCount > 0 ? hiddenCount : undefined,
    },
    { href: '/studio', label: 'Творческая студия', icon: Clapperboard },
  ];

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f3f5f8]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0b0c10]/90 px-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setMobileMenuOpen((v) => !v);
              } else {
                setSidebarCollapsed((v) => !v);
              }
            }}
            className="rounded-xl p-2 text-[#9aa3b2] transition hover:bg-white/10 hover:text-white"
            aria-label="Переключить меню"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link href="/" className="flex items-center gap-2.5">
            <svg
              width="32"
              height="24"
              viewBox="0 0 32 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect width="32" height="24" rx="7" fill="#FF3358" />
              <path d="M13 7.5L21 12L13 16.5V7.5Z" fill="white" />
            </svg>
            <span className="text-lg font-bold tracking-tight text-white">
              Ime<span className="text-[#ff3358]">Tube</span>
            </span>
          </Link>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex max-w-xl flex-1 items-center"
        >
          <div className="relative flex w-full items-center">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск видео, каналов и тем... (клавиша /)"
              className="h-10 w-full rounded-l-full border border-white/10 bg-[#13161d] pl-4 pr-8 text-sm text-white placeholder-[#9aa3b2]/70 outline-none transition focus:border-[#ff3358]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 rounded-full p-1 text-[#9aa3b2] hover:text-white"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="flex h-10 items-center justify-center rounded-r-full border border-l-0 border-white/10 bg-[#1b1f2a] px-4 text-[#9aa3b2] transition hover:bg-[#242938] hover:text-white"
            aria-label="Найти"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        <div className="flex items-center gap-2">
          <Link
            href="/upload"
            className="inline-flex items-center gap-2 rounded-full bg-[#1b1f2a] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#242938]"
          >
            <Upload className="h-4 w-4 text-[#ff3358]" />
            <span className="hidden sm:inline">Загрузить</span>
          </Link>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-[#13161d] p-1 pr-3 text-sm transition hover:bg-[#1b1f2a]"
              >
                <ChannelAvatar
                  name={user.name}
                  avatarColor={user.avatar_color}
                  avatarUrl={user.avatar_url}
                  className="h-8 w-8 text-xs"
                />
                <span className="hidden max-w-[110px] truncate font-medium text-white md:inline">
                  {user.name}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/10 bg-[#13161d] p-2 shadow-2xl">
                  <div className="border-b border-white/10 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                    <p className="truncate text-xs text-[#9aa3b2]">@{user.handle}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      href={`/channel/@${user.handle}`}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#f3f5f8] hover:bg-white/10"
                    >
                      <User className="h-4 w-4 text-[#9aa3b2]" />
                      Мой канал
                    </Link>
                    <Link
                      href="/studio"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#f3f5f8] hover:bg-white/10"
                    >
                      <Clapperboard className="h-4 w-4 text-[#9aa3b2]" />
                      Творческая студия
                    </Link>
                    <Link
                      href="/filters"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#f3f5f8] hover:bg-white/10"
                    >
                      <EyeOff className="h-4 w-4 text-[#9aa3b2]" />
                      Скрытое ({hiddenCount})
                    </Link>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-red-400 hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4" />
                      Выйти
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 rounded-full bg-[#ff3358] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#ff4769]"
            >
              <User className="h-4 w-4" />
              <span>Войти</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside
          className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#0b0c10] p-3 transition-all lg:flex ${
            sidebarCollapsed ? 'w-[76px]' : 'w-60'
          }`}
        >
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-[#1b1f2a] text-white'
                      : 'text-[#9aa3b2] hover:bg-[#13161d] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 overflow-hidden">
                    <Icon
                      className={`h-5 w-5 shrink-0 ${active ? 'text-[#ff3358]' : ''}`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && item.badge !== undefined && (
                    <span className="rounded-full bg-[#ff3358]/20 px-2 py-0.5 text-xs font-semibold text-[#ff6b86]">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="rounded-2xl border border-white/[0.06] bg-[#13161d] px-3.5 py-3 text-xs text-[#9aa3b2]">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                ImeTube
              </div>
              <p className="mt-1 text-[11px] text-[#9aa3b2]">
                Без лишнего шума и навязчивой рекламы.
              </p>
            </div>
          )}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="flex h-full w-64 flex-col justify-between bg-[#0b0c10] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-lg font-bold text-white">
                    <Flame className="h-5 w-5 text-[#ff3358]" />
                    ImeTube
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1.5 text-[#9aa3b2] hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === '/'
                        ? pathname === '/'
                        : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${
                          active
                            ? 'bg-[#1b1f2a] text-white'
                            : 'text-[#9aa3b2] hover:bg-[#13161d] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className={`h-5 w-5 ${active ? 'text-[#ff3358]' : ''}`} />
                          {item.label}
                        </span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-[#ff3358]/20 px-2 py-0.5 text-xs font-semibold text-[#ff6b86]">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            </aside>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
