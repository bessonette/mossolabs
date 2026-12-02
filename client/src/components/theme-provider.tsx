import { useEffect, useMemo, useState } from 'react'
import {
  ThemeContext,
  applyTheme,
  readStoredTheme,
  resolveTheme,
  systemTheme,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme'

export interface ThemeProviderProps {
  /** Force a theme (Storybook's toolbar). Omitted: the saved choice, else the OS setting. */
  theme?: ResolvedTheme
  children: React.ReactNode
}

/**
 * Owns the light/dark choice: applies `.dark` to <html>, saves the choice in localStorage and,
 * while the choice is `system`, follows the OS setting live. Read it with `useTheme()`.
 */
export function ThemeProvider({ theme: forced, children }: ThemeProviderProps) {
  const [preference, setPreference] = useState<ThemePreference>(readStoredTheme)
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme: ResolvedTheme = forced ?? (preference === 'system' ? system : resolveTheme(preference))

  useEffect(() => applyTheme(resolvedTheme), [resolvedTheme])

  const value = useMemo(
    () => ({
      theme: forced ?? preference,
      resolvedTheme,
      setTheme: (next: ThemePreference) => {
        setPreference(next)
        if (!forced) writeStoredTheme(next)
      },
    }),
    [forced, preference, resolvedTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
