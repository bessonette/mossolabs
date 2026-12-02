/** The message to show for anything thrown: an ApiError / Error message, a string, or `{message}`. */
export function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  const m = (error as { message?: unknown } | null | undefined)?.message
  return typeof m === 'string' ? m : undefined
}
