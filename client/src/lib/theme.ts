import { createContext } from 'react'

/**
 * Light / dark theme. The stock shadcn variables in index.css flip on the `.dark` class on <html>.
 * The choice is saved under localStorage `theme` (`light` | `dark`; absent = follow the OS), and
 * index.html applies it before React mounts so the page never flashes. Keep the two in sync.
 */
export type ResolvedTheme = 'light' | 'dark'
export type ThemePreference = ResolvedTheme | 'system'

export const THEME_STORAGE_KEY = 'theme'

export interface ThemeContextValue {
  /** What the user chose (`system` until they toggle). */
  theme: ThemePreference
  /** What is painted right now. */
  resolvedTheme: ResolvedTheme
  setTheme: (theme: ThemePreference) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export const readStoredTheme = (): ThemePreference => {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export const writeStoredTheme = (theme: ThemePreference): void => {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
}

export const systemTheme = (): ResolvedTheme =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export const resolveTheme = (theme: ThemePreference): ResolvedTheme => (theme === 'system' ? systemTheme() : theme)

/** Paint a theme: the `.dark` class on <html> (what Tailwind's `dark:` variant and index.css read). */
export const applyTheme = (resolved: ResolvedTheme): void => {
  document.documentElement.classList.toggle('dark', resolved === 'dark')
}
