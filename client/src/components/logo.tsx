import { cn } from '@/lib/utils'

/** The italic Instrument Serif "m", outlined, placed in a 140-unit tile exactly as the brand guide draws it. */
const M_PATH =
  'M98.4 100.4Q93.7 100.4 91.4 96.5Q89 92.6 91.1 84.4L101.1 46.7Q102.6 41.6 101.6 39.7Q100.6 37.7 98.8 37.7Q96.2 37.7 92.8 41.3Q89.4 44.9 85.7 51Q82 57.1 78.5 64.9Q75 72.7 72 81.1Q69 89.6 67.1 97.8Q66.7 99.2 65.3 99.2L60.2 99.2Q58.4 99.2 58.8 97.5L70.7 46.7Q71.9 41.6 71 39.7Q70.2 37.7 68.4 37.7Q65.9 37.7 62.5 41.3Q59.1 44.9 55.5 51Q51.9 57.1 48.4 64.9Q44.8 72.7 41.9 81.1Q38.9 89.6 37 97.8Q36.7 99.2 35.2 99.2L29.9 99.2Q28.1 99.2 28.5 97.5L40.8 45.6Q41.5 42.8 41 41.2Q40.6 39.5 38.6 39.5Q36.3 39.5 33.5 43Q30.7 46.4 27.2 56Q26.6 57.7 25.3 57.7Q23.4 57.7 24.3 55.4Q27.2 46.4 30.4 41.3Q33.5 36.3 36.8 34.2Q40 32.1 42.8 32.1Q47.1 32.1 48.9 35.3Q50.7 38.5 49 45.8L45.8 59.8Q45.6 60.7 46.1 60.8Q46.7 61 47.1 60.2Q54.6 44.6 60.7 38.4Q66.8 32.1 71.9 32.1Q76.7 32.1 78.7 36Q80.7 39.9 78.9 48L76.2 59.8Q76 60.7 76.6 60.8Q77.1 61 77.5 60.2Q82.4 49.7 86.8 43.5Q91.1 37.3 95 34.7Q98.9 32.1 102.3 32.1Q107.1 32.1 109.3 36Q111.5 39.9 109.3 48L99.4 85.7Q98.5 89.3 99.3 91.1Q100.1 93 102.2 93Q104.8 93 107.3 89.5Q109.8 86.1 112.6 76.4Q113 75 114.3 75Q115.3 75 115.5 75.8Q115.7 76.6 115.4 77.6Q113 86.5 110.1 91.5Q107.2 96.5 104.3 98.4Q101.4 100.4 98.4 100.4'

export interface LogoSymbolProps extends Omit<React.SVGAttributes<SVGSVGElement>, 'height' | 'width'> {
  /** Tile size in px. Minimum 16. */
  size?: number
  /** The Rosso dash-dot-dash under the m. Default: shown from 32px up (the guide drops it below that). */
  marks?: boolean
}

/**
 * The symbol: an ink tile with the m and the three Rosso marks. It follows the theme, so on dark the
 * tile inverts to Carta. Decorative by default (`aria-hidden`); pass `aria-label` when it stands alone.
 */
export function LogoSymbol({ size = 32, marks = size >= 32, className, ...props }: LogoSymbolProps) {
  const labelled = props['aria-label'] !== undefined
  return (
    <svg
      viewBox="0 0 140 140"
      width={size}
      height={size}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      className={cn('shrink-0', className)}
      {...props}
    >
      <rect width="140" height="140" rx="32" fill="var(--foreground)" />
      <path d={M_PATH} fill="var(--background)" />
      {marks && (
        <g fill="var(--brand)">
          <rect x="36" y="111.5" width="19" height="5" rx="2.5" />
          <circle cx="70" cy="114" r="5" />
          <rect x="85" y="111.5" width="19" height="5" rx="2.5" />
        </g>
      )}
    </svg>
  )
}

export interface LogoProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** `lockup`: symbol + wordmark (use wherever there is room). `wordmark`: when the symbol is already nearby. */
  variant?: 'lockup' | 'wordmark'
  /** Height of the symbol tile in px; the wordmark scales from it. Minimum 24 for the lockup. */
  size?: number
}

/**
 * The Mosso Labs logo. "mosso" is always lowercase serif italic, "LABS" always sans caps; never set
 * either in Rosso, and never on mid-tones or images (brand guide, 02 Logo usage). In running text
 * write "Mosso Labs" instead of using this.
 */
export function Logo({ variant = 'lockup', size = 32, className, style, ...props }: LogoProps) {
  return (
    <span
      role="img"
      aria-label="Mosso Labs"
      className={cn('inline-flex items-center text-foreground select-none', className)}
      style={{ gap: size * 0.27, ...style }}
      {...props}
    >
      {variant === 'lockup' && <LogoSymbol size={size} />}
      <span aria-hidden className="flex items-baseline whitespace-nowrap" style={{ gap: size * 0.15, lineHeight: 1 }}>
        <span className="font-serif italic" style={{ fontSize: size * 1.15, letterSpacing: '-0.01em' }}>
          mosso
        </span>
        <span className="font-sans font-semibold uppercase" style={{ fontSize: size * 0.34, letterSpacing: '0.22em' }}>
          Labs
        </span>
      </span>
    </span>
  )
}
