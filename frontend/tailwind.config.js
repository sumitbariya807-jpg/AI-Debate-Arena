/** @type {import('tailwindcss').Config} */
// "Ember & Stone" design system (warm, premium; inspired by Nixtio's
// wellbeing landing page and global-time dashboard).
//
// Existing class names are kept and remapped, so every page picks up the
// new theme: `white` is a warm cream, `neon-cyan` amber (FOR / primary),
// `neon-pink` ember red (AGAINST / warnings), `neon-purple` sage.
const cream = '#F4EDE4';

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        white: cream,
        ink: { DEFAULT: '#0E0905', 900: '#0E0905', 800: '#160F0A', 700: '#1F1610', 600: '#2A1E15' },
        stone: { 50: '#F4EDE4', 100: '#EDE3D8', 200: '#DCD2C5', 300: '#BAB6AF', 400: '#8F877C' },
        ember: { 300: '#F4D4A5', 400: '#E8A06A', 500: '#E38A51', 600: '#CF3102', 700: '#A42506', 800: '#682212' },
        sage: { 300: '#C3CDB2', 400: '#A3B18A', 500: '#788369', 600: '#5A5740' },
        neon: {
          cyan: '#E8A06A', // amber
          pink: '#E0603F', // ember red
          purple: '#A3B18A', // sage
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Unbounded', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'none' } },
        'slow-pan': { '0%': { transform: 'translate3d(-2%, -1%, 0) scale(1.05)' }, '100%': { transform: 'translate3d(2%, 1%, 0) scale(1.05)' } },
        ticker: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        pulseDot: { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0.35 } },
      },
      animation: {
        'fade-up': 'fade-up .6s ease-out both',
        'slow-pan': 'slow-pan 18s ease-in-out infinite alternate',
        ticker: 'ticker 40s linear infinite',
        'pulse-dot': 'pulseDot 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
