// Colour maths: WCAG contrast, and moving a colour until it can be read.
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()

export const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/** t = 0 is a, t = 1 is b. */
export const mix = (a, b, t) => {
  const [x, y] = [channels(a), channels(b)]
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

const luminance = hex => {
  const [r, g, b] = channels(hex).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const contrast = (a, b) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

export const worst = (color, grounds) => Math.min(...grounds.map(g => contrast(color, g)))

/** The nearest step toward `end` (white or black) that reads at `ratio` on every ground. Null when none does. */
export function readable(color, grounds, end, ratio = 4.5) {
  for (let step = 0; step <= 100; step++) {
    const tried = step === 0 ? color.toUpperCase() : mix(color, end, step / 100)
    if (worst(tried, grounds) >= ratio) return tried
  }
  return null
}
