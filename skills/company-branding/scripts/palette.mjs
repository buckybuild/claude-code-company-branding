// A brand's few colours in, every colour Claude Code asks for out.
import { contrast, mix, readable, worst } from './color.mjs'

const STATUS = {
  dark: { success: '#5FBF85', warning: '#E5B454', error: '#F2807F' },
  light: { success: '#15803D', warning: '#B45309', error: '#B91C1C' },
}
// Plan mode has a colour of its own, so it can be told from normal mode at a glance. "permission" stays the accent: Claude Code also draws inline code in it.
const PLAN = { dark: '#6FC3C0', light: '#0F6B6B' }
/** What `strength` sets: how much brand colour each surface takes, and how strong the mark is, in percent. */
export const STRENGTH = {
  subtle: { page: [0.03, 0.015, 0], dark: 0.03, reply: 0.02, yours: 0.92, isSolid: false, mark: { light: 6, dark: 4 } },
  balanced: { page: [0.08, 0.04, 0.015], dark: 0.05, reply: 0.06, yours: 0.88, isSolid: true, mark: { light: 10, dark: 7 } },
  bold: { page: [0.15, 0.09, 0.04], dark: 0.13, reply: 0.16, yours: 0.8, isSolid: true, mark: { light: 18, dark: 13 } },
}
/** The least contrast text may have. The apps refuse anything under 3:1. */
export const CONTRAST = { low: 3, standard: 4.5, high: 7 }
const strengthOf = brand => STRENGTH[brand.strength ?? 'balanced']
const floorOf = brand => CONTRAST[brand.contrast ?? 'standard']

// A terminal's own background can't be read, so these stand in for it.
export const GROUND = { dark: '#1E1E1E', light: '#FFFFFF' }

/** One mode of the terminal theme. `fixes` lists each brand colour that had to move to be readable. */
export function terminalTheme(brand, mode) {
  const isDark = mode === 'dark'
  const [toward, away] = isDark ? ['#FFFFFF', '#000000'] : ['#000000', '#FFFFFF']
  const given = brand.terminal?.[mode] ?? {}
  const fixes = []
  const strength = strengthOf(brand)
  const floor = floorOf(brand)
  const text = given.text ?? (isDark ? '#F5F5F4' : '#1A1A1A')

  if (contrast(text, GROUND[mode]) < floor)
    throw new Error(`terminal.${mode}.text: ${text} falls below ${floor}:1 on ${GROUND[mode]}. Use a ${isDark ? 'lighter' : 'darker'} text colour or leave it out.`)

  // Blocks come first: they are the grounds everything else is read on.
  // One made from the brand colour goes deeper, so the accent on it keeps its hue.
  const block = (name, wanted) => {
    const color = readable(wanted, [text], away, given[name] ? 7 : 11) ?? readable(wanted, [text], away, floor)
    if (!color) throw new Error(`${mode} ${name}: text ${text} can't be read on any shade of ${wanted}`)
    if (given[name] && color !== wanted.toUpperCase()) fixes.push({ mode, name, from: wanted, to: color })
    return color
  }
  const yours = block('userBlock', given.userBlock ?? (isDark ? brand.primary : readable(mix(brand.primary, '#FFFFFF', strength.yours), ['#FFFFFF'], '#000000', 1.12)))
  const reply = block('replyBlock', given.replyBlock ?? (isDark ? mix('#1D2025', brand.primary, strength.reply) : mix('#F4F4F5', brand.primary, strength.reply / 2)))
  const hover = readable(mix(yours, toward, 0.06), [text], away, floor)
  const grounds = [GROUND[mode], yours, reply, hover]

  const words = (name, wanted) => {
    const color = readable(wanted, grounds, toward, floor)
    if (!color) throw new Error(`${mode} ${name}: ${wanted} can't be made readable on the blocks. Leave out terminal.${mode}.userBlock and terminal.${mode}.replyBlock.`)
    if ((given[name] || name === 'accent') && color !== wanted.toUpperCase()) fixes.push({ mode, name, from: wanted, to: color })
    return color
  }
  const accent = words('accent', given.accent ?? brand.accent ?? brand.primary)
  const shimmer = mix(accent, isDark ? '#FFFFFF' : '#000000', 0.45)
  const quiet = words('quiet', given.quiet ?? (isDark ? '#A8A29E' : '#57534E'))
  const faint = words('faint', given.faint ?? (isDark ? '#8A8E99' : '#6B655F'))
  const status = Object.fromEntries(Object.entries(STATUS[mode]).map(([k, v]) => [k, words(k, given[k] ?? v)]))

  const overrides = {
    claude: accent, claudeShimmer: shimmer,
    text, inactive: quiet, subtle: faint,
    suggestion: accent, permission: accent, permissionShimmer: shimmer, remember: accent, planMode: words('planMode', PLAN[mode]),
    promptBorder: accent, promptBorderShimmer: shimmer,
    ...status,
    userMessageBackground: yours,
    userMessageBackgroundHover: hover,
    bashMessageBackgroundColor: reply,
    memoryBackgroundColor: reply,
    composerSidebarBackground: reply,
    selectionBg: readable(mix(accent, GROUND[mode], 0.55), [text], away, floor),
    rate_limit_fill: accent,
    rate_limit_empty: mix(GROUND[mode], text, 0.18),
  }
  const notes = []
  for (const [name, color] of Object.entries(status))
    if ([1, 3, 5].every(i => Math.abs(parseInt(color.slice(i, i + 2), 16) - parseInt(accent.slice(i, i + 2), 16)) <= 24))
      notes.push(`${mode} accent ${accent} looks like ${name} ${color}.`)
  const lowest = Math.min(contrast(text, overrides.selectionBg), ...[text, accent, quiet, faint, ...Object.values(status)].map(c => worst(c, grounds)))
  return { overrides, fixes, lowest, notes }
}

// A tinted page takes a little contrast from these, so they go deeper than the app's own.
const GIT_ON_TINT = { added: '#116329', removed: '#A40E26', modified: '#6F5200', merged: '#6639BA', closed: '#B3261E', conflicting: '#8A3F0C', draft: '#57606A' }

/** What `makeColors` (Claude Code's own helper) needs for the desktop and mobile apps. `step` sets how far apart surfaces sit. */
export function appDefinition(brand, step = 1) {
  const p = brand.primary
  const { page, dark: tint } = strengthOf(brand)
  const from = (base, tint, t) => mix(mix(base, p, tint), '#FFFFFF', t * step)
  const light = {
    'surface-0': mix('#FFFFFF', p, page[0]), 'surface-1': mix('#FFFFFF', p, page[1]), 'surface-2': mix('#FFFFFF', p, page[2]),
    'text-primary': '#0A0A0A', 'text-secondary': '#44403C', 'text-muted': '#57534E',
    ...brand.app?.light,
  }
  const dark = {
    'surface-0': from('#131417', tint, 0), 'surface-1': from('#131417', tint, 0.03),
    'surface-2': from('#131417', tint, 0.06), 'surface-3': from('#131417', tint, 0.09),
    'text-primary': '#F5F5F4', 'text-secondary': '#CFCDCA', 'text-muted': '#ABA8A4',
    ...brand.app?.dark,
  }
  return {
    label: brand.name,
    roles: { accent: brand.accent ?? p },
    light: { gray: { anchors: light }, git: Object.fromEntries(Object.entries(GIT_ON_TINT).map(([k, v]) => [k, readable(v, [light['surface-0']], '#000000', Math.max(5, floorOf(brand)))])) },
    dark: { gray: { anchors: dark } },
    ...(brand.contrast === 'high' && { contrast: 'more' }),
  }
}

/** The person's own messages in the apps: solid brand colour in light mode, the terminal's block in dark or when subtle. */
export function messageInputs(brand, mode, overrides) {
  if (mode === 'dark' || !strengthOf(brand).isSolid) return { 'bg-user-message': overrides.userMessageBackground, 'text-user-message': overrides.text }
  const text = contrast('#FFFFFF', brand.primary) >= 4.5 ? '#FFFFFF' : '#0A0A0A'
  const page = appDefinition(brand).light.gray.anchors['surface-1']
  // A brand colour as pale as the page would leave no bubble to see.
  const seen = readable(brand.primary, [page], '#000000', 1.3)
  return { 'bg-user-message': readable(seen, [text], text === '#FFFFFF' ? '#000000' : '#FFFFFF', floorOf(brand)), 'text-user-message': text }
}

export { contrast }
