import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (t: ThemeMode) => void;
  /** Theme-aware chart palette for Recharts */
  chartColors: {
    grid: string;
    axis: string;
    tooltipBg: string;
    tooltipBorder: string;
    tooltipText: string;
    brand: string;
    normal: string;
    warning: string;
    critical: string;
    alternative: string;
    success: string;
  };
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem('fog-mode-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'light'; // Calm enterprise SaaS light theme is the intentional default
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

  const setTheme = (t: ThemeMode) => {
    setThemeState(t);
    try {
      window.localStorage.setItem('fog-mode-theme', t);
    } catch {
      // ignore storage errors
    }
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(t);
    root.setAttribute('data-theme', t);
  };

  useEffect(() => {
    setTheme(theme);
  }, []);

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  const chartColors =
    theme === 'light'
      ? {
          grid: 'rgba(23, 43, 77, 0.08)',
          axis: '#61738A',
          tooltipBg: '#FFFFFF',
          tooltipBorder: '#E1E8F0',
          tooltipText: '#172B4D',
          brand: '#2563EB',
          normal: '#0891B2',
          warning: '#B45309',
          critical: '#BE123C',
          alternative: '#7C3AED',
          success: '#15803D',
        }
      : {
          grid: 'rgba(255, 255, 255, 0.07)',
          axis: '#A4B2C5',
          tooltipBg: '#101B2B',
          tooltipBorder: '#26364B',
          tooltipText: '#F1F5F9',
          brand: '#60A5FA',
          normal: '#22D3EE',
          warning: '#FBBF24',
          critical: '#FB7185',
          alternative: '#A78BFA',
          success: '#34D399',
        };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, chartColors }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
