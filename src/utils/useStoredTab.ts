import { useEffect, useState } from 'react';

/** Keeps the last opened page on this device, so a reload returns to it. */
export function useStoredTab<T extends string>(key: string, initial: T) {
  const [tab, setTab] = useState<T>(() => {
    try { return (localStorage.getItem(`tab:${key}`) as T) || initial; } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(`tab:${key}`, tab); } catch { /* storage blocked */ }
  }, [key, tab]);
  return [tab, setTab] as const;
}
