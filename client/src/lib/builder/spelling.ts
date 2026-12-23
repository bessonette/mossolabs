/**
 * Spelling, on the text version of an email. The dictionaries are large (about 550 KB each),
 * so they and the checker (nspell, Hunspell's format) load only when someone asks for a check.
 * English only for now; a workspace's own words (brand and product names) go in `ignore`.
 */
export const SPELLING_LANGUAGES = ['en-GB', 'en-US'] as const
export type SpellingLanguage = (typeof SPELLING_LANGUAGES)[number]
export const SPELLING_LANGUAGE_LABELS: Record<SpellingLanguage, string> = { 'en-GB': 'English (UK)', 'en-US': 'English (US)' }

export type Misspelling = { word: string; count: number; suggestions: string[] }

/**
 * The words worth checking, with how often each appears. Left out: addresses, ESP tags
 * ({{ name }}, *|NAME|*, %%name%%, [name]), anything with a digit, and words in capitals
 * (acronyms and codes).
 */
export function wordsToCheck(text: string): Map<string, number> {
  const copy = text
    .replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\*\|[\s\S]*?\|\*|%%[\s\S]*?%%|<%[\s\S]*?%>|\[[^\]\n]*\]/g, ' ')
    .replace(/\(?(?:https?:\/\/|mailto:|www\.)\S+/gi, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
  const words = new Map<string, number>()
  for (const m of copy.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu)) {
    const word = m[0].replace(/’/g, "'")
    if (word.length < 2 || /\p{N}/u.test(word) || word === word.toUpperCase()) continue
    words.set(word, (words.get(word) ?? 0) + 1)
  }
  return words
}

type Speller = { correct(word: string): boolean; suggest(word: string): string[] }
const loaded = new Map<SpellingLanguage, Promise<Speller>>()

function load(language: SpellingLanguage): Promise<Speller> {
  let speller = loaded.get(language)
  if (!speller) {
    speller = (async () => {
      const [{ default: nspell }, aff, dic] = await Promise.all(
        language === 'en-US'
          ? [import('nspell'), import('../../../node_modules/dictionary-en/index.aff?raw'), import('../../../node_modules/dictionary-en/index.dic?raw')]
          : [import('nspell'), import('../../../node_modules/dictionary-en-gb/index.aff?raw'), import('../../../node_modules/dictionary-en-gb/index.dic?raw')],
      )
      return nspell(aff.default, dic.default)
    })()
    loaded.set(language, speller)
    speller.catch(() => loaded.delete(language))
  }
  return speller
}

/** Suggestions cost time: only the first misspellings get them. */
const SUGGEST_FOR = 25

/** The words of `text` the dictionary does not know, most frequent first. `ignore` is matched without case. */
export async function checkSpelling(text: string, language: SpellingLanguage, ignore: Iterable<string> = []): Promise<Misspelling[]> {
  const speller = await load(language)
  const skip = new Set([...ignore].map((w) => w.toLowerCase()))
  const wrong = [...wordsToCheck(text)]
    .filter(([word]) => !skip.has(word.toLowerCase()) && !speller.correct(word) && !speller.correct(word.toLowerCase()))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return wrong.map(([word, count], i) => ({ word, count, suggestions: i < SUGGEST_FOR ? speller.suggest(word).slice(0, 3) : [] }))
}
