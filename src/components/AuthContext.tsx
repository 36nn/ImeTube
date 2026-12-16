'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthModal } from './AuthModal';

export interface ClientUser {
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

interface AuthContextValue {
  user: ClientUser | null;
  loading: boolean;
  subscriptionsCount: number;
  hiddenCount: number;
  refreshAuth: () => Promise<void>;
  openAuthModal: (mode?: 'login' | 'register') => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscriptionsCount, setSubscriptionsCount] = useState(0);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'login' | 'register'>('login');

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setSubscriptionsCount(data.subscriptionsCount ?? 0);
      setHiddenCount(data.hiddenCount ?? 0);
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setUser(data.user ?? null);
        setSubscriptionsCount(data.subscriptionsCount ?? 0);
        setHiddenCount(data.hiddenCount ?? 0);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setModalMode(mode);
    setModalOpen(true);
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    await refreshAuth();
  }, [refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        subscriptionsCount,
        hiddenCount,
        refreshAuth,
        openAuthModal,
        logout,
      }}
    >
      {children}
      {modalOpen && (
        <AuthModal
          key={modalMode}
          open={modalOpen}
          initialMode={modalMode}
          onClose={() => setModalOpen(false)}
          onSuccess={async () => {
            await refreshAuth();
            setModalOpen(false);
          }}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
