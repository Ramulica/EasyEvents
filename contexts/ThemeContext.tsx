import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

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
const THEME_MS = 420;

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

function paletteFor(mode: ThemeMode) {
  return mode === 'dark' ? darkColors : lightColors;
}

/** Covers the old theme and fades out so light and dark cross over. */
function ThemeFade({ color }: { color: string }) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withTiming(0, { duration: THEME_MS, easing: Easing.out(Easing.cubic) });
  }, [opacity]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.fade, { backgroundColor: color }, style]}
    />
  );
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [colors, setColors] = useState<ThemeColors>(lightColors);
  const [ready, setReady] = useState(false);
  const [fade, setFade] = useState<{ id: number; color: string } | null>(null);
  const colorsRef = useRef(colors);
  const fadeId = useRef(0);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduceMotionRef = useRef(false);
  colorsRef.current = colors;

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored === 'light' || stored === 'dark') {
          setModeState(stored);
          setColors(paletteFor(stored));
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (alive) reduceMotionRef.current = enabled;
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      reduceMotionRef.current = enabled;
    });
    return () => {
      alive = false;
      sub.remove();
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
    };
  }, []);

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
    if (next === mode) return;
    const target = paletteFor(next);
    if (!reduceMotionRef.current) {
      fadeId.current += 1;
      setFade({ id: fadeId.current, color: colorsRef.current.mist });
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
      fadeTimer.current = setTimeout(() => setFade(null), THEME_MS + 40);
    }
    setModeState(next);
    colorsRef.current = target;
    setColors(target);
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

  return (
    <ThemeContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {fade ? <ThemeFade key={fade.id} color={fade.color} /> : null}
      </View>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fade: {
    ...StyleSheet.absoluteFill,
    zIndex: 10000,
  },
});
