/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        void: '#03060D',
        abyss: '#060B16',
        cyan: {
          neon: '#00F0FF',
          dim: '#0891B2',
        },
        violet: {
          neon: '#8B5CF6',
          pulse: '#A855F7',
        },
        safe: '#10B981',
        tight: '#F59E0B',
        risk: '#FF3B6B',
        unknown: '#64748B',
      },
      boxShadow: {
        glass: '0 8px 40px -12px rgba(0, 0, 0, 0.75), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)',
        cyan: '0 0 28px -6px rgba(0, 240, 255, 0.45)',
        violet: '0 0 28px -6px rgba(139, 92, 246, 0.45)',
        risk: '0 0 32px -6px rgba(255, 59, 107, 0.5)',
      },
      animation: {
        'pulse-slow': 'pulse 3.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scan': 'scan 6s linear infinite',
      },
      keyframes: {
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
    },
  },
  plugins: [],
};
