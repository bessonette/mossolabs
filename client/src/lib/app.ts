/** The product name shown in the top bar, footer and titles. The init script renames it. */
export const APP_NAME = 'Mosso Labs'

/** TanStack Router / Query devtools: dev only, and off in the e2e stack (VITE_DEVTOOLS=off) so screenshots are clean. */
export const SHOW_DEVTOOLS = import.meta.env.DEV && import.meta.env.VITE_DEVTOOLS !== 'off'
