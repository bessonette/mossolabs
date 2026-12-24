import { createContext } from 'react'
import type { ClientFont } from './fonts'

/**
 * The fonts the editor can load into its canvas and offer in its font fields: the API's origin
 * (bundled fonts are at `{origin}/f/b/{key}.woff2`) and the client's uploads. Null outside the
 * editor (the published render loads nothing; the embed script does).
 */
export const FontsContext = createContext<{ origin: string; uploads: readonly ClientFont[] } | null>(null)
