import type { Config } from 'tailwindcss';

// Offroad look: warm sand backgrounds, forest-dark ink, trail-orange for primary actions, signal red for SOS.
// The slate scale is re-tinted so every existing `slate-*` class picks up the theme without touching each page.
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: {
          50: '#f7f2e8', 100: '#eee6d5', 200: '#ded3ba', 300: '#c6b998', 400: '#9d9477',
          500: '#76735c', 600: '#5a5944', 700: '#3f4330', 800: '#252d1f', 900: '#161b12',
        },
        trail: { 400: '#f08a3c', 500: '#e8700e', 600: '#c85a05' },
        sos: { 500: '#dc2626', 600: '#b91c1c', 700: '#8f1414' },
        moss: { 100: '#e3efd6', 500: '#5d8a3a', 700: '#3c5e24' },
      },
      borderRadius: { lg: '1rem', xl: '1.25rem' },
      borderColor: { DEFAULT: '#ded3ba' },
      boxShadow: { card: '0 2px 0 rgba(37,45,31,0.08), 0 8px 20px -12px rgba(37,45,31,0.35)' },
      keyframes: {
        pop: { '0%': { transform: 'scale(0.6)', opacity: '0' }, '70%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)', opacity: '1' } },
        ring: { '0%': { boxShadow: '0 0 0 0 rgba(220,38,38,0.55)' }, '100%': { boxShadow: '0 0 0 22px rgba(220,38,38,0)' } },
        fall: { '0%': { transform: 'translateY(-10vh) rotate(0deg)', opacity: '1' }, '100%': { transform: 'translateY(105vh) rotate(720deg)', opacity: '0.9' } },
        fill: { from: { width: '0%' } },
      },
      animation: {
        pop: 'pop 0.5s ease-out both',
        ring: 'ring 1.8s ease-out infinite',
        fall: 'fall 3.2s ease-in forwards',
        fill: 'fill 0.9s ease-out both',
      },
    },
  },
  plugins: [],
} satisfies Config;
