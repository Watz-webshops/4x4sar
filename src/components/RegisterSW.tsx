'use client';
import { useEffect } from 'react';

/** The service worker shows an offline page with advice, also for people who never switched notifications on. */
export default function RegisterSW() {
  useEffect(() => { navigator.serviceWorker?.register('/sw.js').catch(() => null); }, []);
  return null;
}
