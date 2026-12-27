'use client';
import { useEffect, useState } from 'react';

const COLORS = ['#e8700e', '#5d8a3a', '#dc2626', '#f0c419', '#252d1f'];

/** One-off confetti burst, pure CSS. Skipped for users who prefer reduced motion. */
export default function Confetti({ count = 36 }: { count?: number }) {
  const [bits, setBits] = useState<{ left: number; delay: number; color: string; size: number }[]>([]);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setBits(Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100, delay: Math.random() * 0.9, color: COLORS[i % COLORS.length], size: 6 + Math.random() * 6,
    })));
    const t = setTimeout(() => setBits([]), 5000);
    return () => clearTimeout(t);
  }, [count]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {bits.map((b, i) => (
        <span key={i} className="absolute top-0 animate-fall rounded-sm"
          style={{ left: `${b.left}%`, width: b.size, height: b.size * 1.6, background: b.color, animationDelay: `${b.delay}s` }} />
      ))}
    </div>
  );
}
