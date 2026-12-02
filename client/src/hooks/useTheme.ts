import { useContext } from 'react'
import { ThemeContext, type ThemeContextValue } from '@/lib/theme'

export type { ResolvedTheme, ThemePreference, ThemeContextValue } from '@/lib/theme'

/** The current theme and a setter. Outside a ThemeProvider it reports light and can't change it. */
export function useTheme(): ThemeContextValue {
  return (
    useContext(ThemeContext) ?? {
      theme: 'light',
      resolvedTheme: 'light',
      setTheme: () => {},
    }
  )
}
