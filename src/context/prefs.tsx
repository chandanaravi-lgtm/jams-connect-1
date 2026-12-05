import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { TextSize, ThemeMode } from '../shared/types';
import { normalizeTextSize, normalizeTheme } from '../shared/rules';
import { apiFetch } from '../lib/api';

const DEVICE_PREFS_KEY = 'jams.device-prefs';
const LEGACY_UI_KEY = 'jams.ui';

interface DevicePrefs {
  theme: ThemeMode;
  textSize: TextSize;
}

interface PrefsContextValue extends DevicePrefs {
  setTheme: (theme: ThemeMode, syncServer?: boolean) => void;
  toggleTheme: (syncServer?: boolean) => void;
  setTextSize: (size: TextSize, syncServer?: boolean) => void;
  applyServerPrefs: (prefs?: Partial<DevicePrefs> | null) => void;
}

const PrefsContext = createContext<PrefsContextValue | null>(null);

function readStoredPrefs(): DevicePrefs {
  try {
    const raw = localStorage.getItem(DEVICE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: normalizeTheme(parsed?.theme),
        textSize: normalizeTextSize(parsed?.textSize),
      };
    }
    const legacy = localStorage.getItem(LEGACY_UI_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      const normalized: DevicePrefs = {
        theme: normalizeTheme(parsed?.theme),
        textSize: normalizeTextSize(parsed?.textSize),
      };
      localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(normalized));
      localStorage.removeItem(LEGACY_UI_KEY);
      return normalized;
    }
  } catch {
    // ignore storage errors
  }
  return { theme: 'light', textSize: 'normal' };
}

function applyDomPrefs(prefs: DevicePrefs) {
  const root = document.documentElement;
  root.classList.toggle('dark', prefs.theme === 'dark');
  root.classList.toggle('text-large', prefs.textSize === 'large');
}

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<DevicePrefs>(() => readStoredPrefs());

  useEffect(() => {
    applyDomPrefs(prefs);
    try {
      localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const persistServer = useCallback((next: DevicePrefs, syncServer?: boolean) => {
    if (!syncServer) return;
    apiFetch('/api/v1/me/ui-prefs', {
      method: 'PUT',
      body: JSON.stringify(next),
    }).catch(() => {});
  }, []);

  const setTheme = useCallback((theme: ThemeMode, syncServer = false) => {
    setPrefs((prev) => {
      const next = { ...prev, theme: normalizeTheme(theme) };
      persistServer(next, syncServer);
      return next;
    });
  }, [persistServer]);

  const toggleTheme = useCallback((syncServer = false) => {
    setPrefs((prev) => {
      const next: DevicePrefs = { ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' };
      persistServer(next, syncServer);
      return next;
    });
  }, [persistServer]);

  const setTextSize = useCallback((textSize: TextSize, syncServer = false) => {
    setPrefs((prev) => {
      const next = { ...prev, textSize: normalizeTextSize(textSize) };
      persistServer(next, syncServer);
      return next;
    });
  }, [persistServer]);

  const applyServerPrefs = useCallback((serverPrefs?: Partial<DevicePrefs> | null) => {
    if (!serverPrefs) return;
    setPrefs((prev) => {
      const nextTheme = serverPrefs.theme ? normalizeTheme(serverPrefs.theme) : prev.theme;
      const nextSize = serverPrefs.textSize ? normalizeTextSize(serverPrefs.textSize) : prev.textSize;
      if (nextTheme === prev.theme && nextSize === prev.textSize) return prev;
      return { theme: nextTheme, textSize: nextSize };
    });
  }, []);

  return (
    <PrefsContext.Provider
      value={{
        theme: prefs.theme,
        textSize: prefs.textSize,
        setTheme,
        toggleTheme,
        setTextSize,
        applyServerPrefs,
      }}
    >
      {children}
    </PrefsContext.Provider>
  );
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider');
  return ctx;
}
