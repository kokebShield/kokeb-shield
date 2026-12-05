import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ThemeName = 'dark' | 'light';

export type ThemeContextValue = {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  largeText: boolean;
  setLargeText: (largeText: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readSystemTheme(): ThemeName {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/**
 * Theme and large-text stay in memory for this page load.
 * Nothing is written to localStorage, sessionStorage, or a cookie.
 * Pass `theme` or `largeText` to control them from a parent store.
 */
export function ThemeProvider({
  theme: themeProp,
  largeText: largeTextProp,
  children,
}: {
  theme?: ThemeName | undefined;
  largeText?: boolean | undefined;
  children: ReactNode;
}) {
  const [themeState, setThemeState] = useState<ThemeName>(readSystemTheme);
  const [largeTextState, setLargeTextState] = useState(false);
  const themeChosen = useRef(false);

  const theme = themeProp ?? themeState;
  const largeText = largeTextProp ?? largeTextState;

  useEffect(() => {
    if (themeProp !== undefined || themeChosen.current) return;
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => setThemeState(media.matches ? 'light' : 'dark');
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [themeProp]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (largeText) root.dataset.largeText = 'true';
    else delete root.dataset.largeText;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.largeText;
    };
  }, [theme, largeText]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: (next) => {
        themeChosen.current = true;
        setThemeState(next);
      },
      largeText,
      setLargeText: setLargeTextState,
    }),
    [theme, largeText],
  );

  return (
    <ThemeContext.Provider value={value}>
      <div
        data-theme={theme}
        {...(largeText ? { 'data-large-text': 'true' } : {})}
        className="min-h-full bg-bg text-ink"
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used within ThemeProvider');
  return value;
}
