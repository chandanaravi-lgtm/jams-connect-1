import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { UserSummary } from '../shared/types';
import { usePrefs } from './prefs';

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  signingOut: boolean;
  refreshMe: () => Promise<UserSummary | null>;
  setAuthUser: (u: UserSummary | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_CHANNEL = 'jams-auth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const { applyServerPrefs } = usePrefs();

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserSummary | null }>('/api/v1/me');
      setUser(data.user);
      if (data.user?.uiPrefs) {
        applyServerPrefs(data.user.uiPrefs);
      }
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyServerPrefs]);

  useEffect(() => {
    refreshMe();
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) refreshMe();
    };
    window.addEventListener('pageshow', onPageShow);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL);
      channel.onmessage = (ev) => {
        if (ev.data === 'logout') {
          setUser(null);
        } else if (ev.data === 'login') {
          refreshMe();
        }
      };
    }

    return () => {
      window.removeEventListener('pageshow', onPageShow);
      channel?.close();
    };
  }, [refreshMe]);

  const setAuthUser = useCallback(
    (next: UserSummary | null) => {
      setUser(next);
      if (next?.uiPrefs) {
        applyServerPrefs(next.uiPrefs);
      }
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(AUTH_CHANNEL);
        ch.postMessage(next ? 'login' : 'logout');
        ch.close();
      }
    },
    [applyServerPrefs],
  );

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // always clear local session state even if network call fails
    } finally {
      setUser(null);
      setSigningOut(false);
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(AUTH_CHANNEL);
        ch.postMessage('logout');
        ch.close();
      }
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signingOut, refreshMe, setAuthUser, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
