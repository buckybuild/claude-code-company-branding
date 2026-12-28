// The type and sound of the desktop app, from the brand file's plain choices.

/** `style` for `$.theme.set`; null when the brand sets no type. */
export function styleOf({ font }) {
  if (!font) return null
  const text = { ...(font.family && { fontFamily: [font.family] }), ...(font.size && { fontSize: font.size, lineHeight: Math.min(48, Math.round(font.size * 1.55)) }) }
  const heading = { ...(font.headingFamily && { fontFamily: [font.headingFamily] }), ...(font.headingWeight && { fontWeight: font.headingWeight }) }
  const style = { ...(Object.keys(text).length && { Text: text }), ...(Object.keys(heading).length && { Heading: heading }) }
  return Object.keys(style).length ? style : null
}

const VOICE = {
  soft: { wave: 'sine', attack: 0.02, release: 0.5, gain: 0.3 },
  bell: { wave: 'bell', attack: 0.005, release: 0.9, gain: 0.25 },
  wood: { wave: 'triangle', attack: 0.003, release: 0.12, gain: 0.35, filter: { type: 'lowpass', hz: 1800 } },
}
// Rising when it's finished, level when it needs you, falling when it failed.
const TUNE = { send: ['G4'], done: ['C5', 'G5'], ask: ['E5', 'E5'], error: ['E4', 'C4'] }
const AMBIENCE = {
  rain: { layers: [{ wave: 'pink', drone: true, gain: 0.12, filter: { type: 'lowpass', hz: 2400 } }, { wave: 'crackle', scatter: 3, gain: 0.08 }] },
  room: { layers: [{ wave: 'brown', drone: true, gain: 0.15, filter: { type: 'lowpass', hz: 500 } }] },
}

/** `sound` for `$.theme.set`; null when the brand asks for none. */
export function soundOf({ sound }) {
  if (!sound) return null
  const cues = Object.fromEntries(sound.on.map(moment => [moment, { layers: [{ ...VOICE[sound.style], notes: TUNE[moment], step: 0.12 }] }]))
  return { cues, ...(sound.ambience !== 'none' && { ambience: AMBIENCE[sound.ambience] }) }
}
