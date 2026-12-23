import { useCallback, useState } from 'react'

const read = (key: string): string[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(list) ? list.filter((w): w is string => typeof w === 'string') : []
  } catch {
    return []
  }
}

/**
 * The words a workspace's spelling check leaves alone (brand and product names), kept in this
 * browser: localStorage `spelling-ignore:{agency}/{workspace}`.
 */
export function useIgnoredWords(agency: string, workspace: string): [string[], (word: string) => void] {
  const key = `spelling-ignore:${agency}/${workspace}`
  const [words, setWords] = useState(() => read(key))
  const ignore = useCallback(
    (word: string) =>
      setWords((current) => {
        if (current.includes(word)) return current
        const next = [...current, word]
        try {
          localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // Private mode: the word is ignored for this page.
        }
        return next
      }),
    [key],
  )
  return [words, ignore]
}
