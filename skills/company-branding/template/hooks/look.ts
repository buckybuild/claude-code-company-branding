import type { PluginOptions, ThemeColors, ThemeSetArgs } from 'claude-code'

import { BRAND, SCENE, SOUND, STYLE } from './brand'

type Parts = typeof BRAND.has

/** The parts to show: built in by the company, and not switched off by this person. */
export const partsFor = (options: PluginOptions): Parts =>
  Object.fromEntries(Object.entries(BRAND.has).map(([part, isIn]) => [part, isIn && options[part] !== false])) as Parts

/** The backdrop, held still for someone who switched movement off. */
export const sceneFor = (has: Parts): string | null =>
  !has.background || SCENE === null ? null : has.animation ? SCENE : SCENE.replace(/@keyframes k.*?(?=<\/style>)/, '')

/** The themes to try, fullest first. */
export function themesFor(colors: ThemeColors, has: Parts): ThemeSetArgs[] {
  const plain = (inputs: ThemeColors['inputs']['light']) =>
    inputs && Object.fromEntries(Object.entries(inputs).filter(([name]) => !name.endsWith('-user-message'))) as typeof inputs
  const base = has.messages ? colors : { ...colors, inputs: { light: plain(colors.inputs.light), dark: plain(colors.inputs.dark) } }
  const backdrop = has.background ? { backdrop: { scene: 'mark', glass: { blur: 0 } } } : {}
  const full: ThemeSetArgs = { colors: base, ...backdrop, ...(has.font && STYLE ? { style: STYLE } : {}), ...(has.sound && SOUND ? { sound: SOUND } : {}) }
  return [full, { colors: base, ...backdrop }, { colors: base }]
    .filter((theme, i, all) => i === 0 || Object.keys(theme).length < Object.keys(all[i - 1]!).length)
}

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
