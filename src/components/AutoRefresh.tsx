'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Keeps a page current. Pauses while the screen is off or the tab is hidden (battery, data) and while offline:
 * a refresh without connection would replace the page, position included, by a browser error.
 */
export default function AutoRefresh({ seconds = 3 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const go = () => { if (!document.hidden && navigator.onLine) router.refresh(); };
    const t = setInterval(go, seconds * 1000);
    document.addEventListener('visibilitychange', go);
    window.addEventListener('online', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); window.removeEventListener('online', go); };
  }, [router, seconds]);
  return null;
}
