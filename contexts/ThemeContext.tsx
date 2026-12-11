import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { darkColors, lightColors, type ThemeColors } from '@/lib/theme';

type ThemeMode = 'light' | 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'easyevents.theme.v1';
const STYLE_ID = 'easyevents-theme-bg';

function paintImportant(el: HTMLElement | null | undefined, bg: string) {
  if (!el) return;
  el.style.setProperty('background-color', bg, 'important');
}

function syncDocumentBackground(bg: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;

  document.documentElement.style.setProperty('--ee-bg', bg);
  paintImportant(document.documentElement, bg);
  paintImportant(document.body, bg);

  let styleTag = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = STYLE_ID;
    document.head.appendChild(styleTag);
  }
  styleTag.textContent = `
    html, body, #root {
      background-color: ${bg} !important;
      min-height: 100% !important;
    }
    #root, #root > div {
      background-color: ${bg} !important;
      min-height: 100% !important;
    }
  `;

  const root = document.getElementById('root');
  paintImportant(root, bg);
  if (root) {
    Array.from(root.children).forEach((child) => paintImportant(child as HTMLElement, bg));
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored === 'light' || stored === 'dark') setModeState(stored);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const colors = mode === 'dark' ? darkColors : lightColors;

  useEffect(() => {
    if (!ready) return;
    syncDocumentBackground(colors.mist);
    // RN-web mounts wrappers after first paint — repaint a few times
    const t1 = setTimeout(() => syncDocumentBackground(colors.mist), 50);
    const t2 = setTimeout(() => syncDocumentBackground(colors.mist), 250);
    const t3 = setTimeout(() => syncDocumentBackground(colors.mist), 800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [colors.mist, ready]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colors,
      toggleTheme: () => setMode(mode === 'dark' ? 'light' : 'dark'),
      setMode,
    }),
    [mode, colors]
  );

  if (!ready) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
