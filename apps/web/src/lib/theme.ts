import type { ThemeMode } from '@sela/contracts';

export const THEME_STORAGE_KEY = 'sela.theme';
const THEME_COLORS = { light: '#eef2f6', dark: '#0a1018' } as const;

export function readStoredTheme(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'light' || value === 'dark' || value === 'system') return value;
  } catch {
    /* localStorage tidak tersedia */
  }
  return 'system';
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

/** Terapkan tema ke <html data-theme> + meta theme-color adaptif (PWA). */
export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = mode;
  const resolved = resolveTheme(mode);
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta) => {
    if (mode === 'system') {
      const media = meta.getAttribute('data-media') ?? meta.media;
      if (media) meta.media = media;
      meta.content = media.includes('dark') ? THEME_COLORS.dark : THEME_COLORS.light;
    } else {
      if (meta.media) meta.setAttribute('data-media', meta.media);
      meta.removeAttribute('media');
      meta.content = THEME_COLORS[resolved];
    }
  });
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    /* abaikan */
  }
}
