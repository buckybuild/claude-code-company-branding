// A brand's few colours in, every colour Claude Code asks for out.
import { contrast, mix, readable, worst } from './color.mjs'

const STATUS = {
  dark: { success: '#5FBF85', warning: '#E5B454', error: '#F2807F' },
  light: { success: '#15803D', warning: '#B45309', error: '#B91C1C' },
}
// A terminal's own background can't be read, so these stand in for it.
export const GROUND = { dark: '#1E1E1E', light: '#FFFFFF' }

/** One mode of the terminal theme. `fixes` lists each brand colour that had to move to be readable. */
export function terminalTheme(brand, mode) {
  const isDark = mode === 'dark'
  const [toward, away] = isDark ? ['#FFFFFF', '#000000'] : ['#000000', '#FFFFFF']
  const given = brand.terminal?.[mode] ?? {}
  const fixes = []
  const text = given.text ?? (isDark ? '#F5F5F4' : '#1A1A1A')

  // Blocks come first: they are the grounds everything else is read on.
  // One made from the brand colour goes deeper, so the accent on it keeps its hue.
  const block = (name, wanted) => {
    const color = readable(wanted, [text], away, given[name] ? 7 : 11)
    if (!color) throw new Error(`${mode} ${name}: text ${text} can't be read on any shade of ${wanted}`)
    if (given[name] && color !== wanted.toUpperCase()) fixes.push({ mode, name, from: wanted, to: color })
    return color
  }
  const yours = block('userBlock', given.userBlock ?? (isDark ? brand.primary : mix(brand.primary, '#FFFFFF', 0.88)))
  const reply = block('replyBlock', given.replyBlock ?? (isDark ? mix('#1D2025', brand.primary, 0.06) : mix('#F4F4F5', brand.primary, 0.03)))
  const grounds = [GROUND[mode], yours, reply]

  const words = (name, wanted) => {
    const color = readable(wanted, grounds, toward)
    if (!color) throw new Error(`${mode} ${name}: ${wanted} can't be made readable on the blocks`)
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
    suggestion: accent, permission: accent, permissionShimmer: shimmer, remember: accent, planMode: accent,
    promptBorder: accent, promptBorderShimmer: shimmer,
    ...status,
    userMessageBackground: yours,
    userMessageBackgroundHover: mix(yours, toward, 0.06),
    bashMessageBackgroundColor: reply,
    memoryBackgroundColor: reply,
    composerSidebarBackground: reply,
    selectionBg: readable(mix(accent, GROUND[mode], 0.55), [text], away, 4.5),
    rate_limit_fill: accent,
    rate_limit_empty: mix(GROUND[mode], text, 0.18),
  }
  return { overrides, fixes, lowest: Math.min(...[text, accent, quiet, faint, ...Object.values(status)].map(c => worst(c, grounds))) }
}

/** What `makeColors` (Claude Code's own helper) needs for the desktop and mobile apps. `step` sets how far apart surfaces sit. */
export function appDefinition(brand, step = 1) {
  const p = brand.primary
  const from = (base, tint, t) => mix(mix(base, p, tint), '#FFFFFF', t * step)
  const light = {
    'surface-0': '#F9F9F8', 'surface-1': '#FCFCFB', 'surface-2': '#FFFFFF',
    'text-primary': '#0A0A0A', 'text-secondary': '#44403C', 'text-muted': '#57534E',
    ...brand.app?.light,
  }
  const dark = {
    'surface-0': from('#131417', 0.05, 0), 'surface-1': from('#131417', 0.05, 0.03),
    'surface-2': from('#131417', 0.05, 0.06), 'surface-3': from('#131417', 0.05, 0.09),
    'text-primary': '#F5F5F4', 'text-secondary': '#CFCDCA', 'text-muted': '#ABA8A4',
    ...brand.app?.dark,
  }
  return {
    label: brand.name,
    roles: { accent: brand.accent ?? p },
    light: { gray: { anchors: light } },
    dark: { gray: { anchors: dark } },
  }
}

/** The person's own messages in the apps: the same blocks as the terminal's. */
export const messageInputs = overrides => ({
  'bg-user-message': overrides.userMessageBackground,
  'text-user-message': overrides.text,
})

export { contrast }
