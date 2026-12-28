import { BRAND } from './brand'

/** Which logo suits the theme. Null where the background can't be known: plain letters read on both. */
export function toneOf(theme: unknown): 'dark' | 'light' | null {
  if (theme === undefined) return 'dark'
  if (typeof theme !== 'string' || theme === 'auto') return null
  if (theme.startsWith('custom:') && !theme.startsWith('custom:__PLUGIN__:')) return null
  return /light/.test(theme) ? 'light' : 'dark'
}

/** Answers are kept by their last words, enough to know one again. */
export const tailOf = (text: string) => text.trim().slice(-200)

/** A turn's answer, not a note between steps. */
export const isAnswer = (text: string, answers: readonly string[]) => text.trim() !== '' && answers.includes(tailOf(text))

/** The last thing Claude said before each of the person's prompts, for a chat that was resumed. */
export function answersIn(messages: readonly { role: string; text: string; toolResults?: readonly unknown[] }[]): string[] {
  const found: string[] = []
  let last = ''
  for (const m of messages) {
    if (m.role === 'assistant') { if (m.text.trim()) last = m.text; continue }
    if (m.toolResults?.length) { last = ''; continue }
    if (last) found.push(tailOf(last))
    last = ''
  }
  if (last) found.push(tailOf(last))
  return found
}

/** The brand's word for the moment, or Claude Code's own. The same word in gives the same word out, so it holds still. */
export function wordFor(phase: string, word: string): string {
  const list = BRAND.words[phase]
  if (!list?.length) return word
  let sum = 0
  for (const c of word) sum += c.charCodeAt(0)
  return list[sum % list.length]!
}
