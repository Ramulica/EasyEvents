import { useSyncExternalStore } from 'react';

// One shared clock for the whole app, so "now / next / ended" labels stay fresh
// without every card running its own timer.
const TICK_MS = 30_000;
let current = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => current;

/** Current time in milliseconds, refreshed about twice a minute. */
export function useNow() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
