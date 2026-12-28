// The company's mark, faint, behind the chat in the desktop and mobile apps.
const fail = message => { throw new Error(`logo.mark: ${message}`) }

/** A one-colour SVG, with its own colours taken out so the scene can set them for each mode. */
export function readMark(svg) {
  const open = svg.match(/<svg\b[^>]*>/i)?.[0] ?? fail('must be an SVG')
  const viewBox = open.match(/\bviewBox="([\d\s.,-]+)"/)?.[1] ?? fail('the SVG needs a viewBox')
  if (/<(image|style|script|foreignObject|text|use|linearGradient|radialGradient|filter)\b|<!DOCTYPE|<!\[CDATA|url\(|href=|data:|\son\w+=/i.test(svg)) fail('use plain shapes in one colour, with no pictures, text, styles or links')
  const body = svg.slice(svg.indexOf(open) + open.length, svg.lastIndexOf('</svg>'))
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(title|desc|metadata)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/\s(fill|stroke)="(?!none")[^"]*"/g, ' $1="currentColor"')
    .replace(/>\s+</g, '><').trim()
  if (!body) fail('the SVG is empty')
  if (body.length > 40_000) fail('must be under 40,000 characters')
  return { viewBox, body, isStroked: /\bfill="none"/.test(open) }
}

/** Centred in the window. A scene can't see whether the sidebar is open, so it can't centre on the chat alone. */
export const sceneOf = ({ primary, logo: { mark } }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet"><style>.m{color:${primary};opacity:.1}@media (prefers-color-scheme:dark){.m{color:#fff;opacity:.07}}</style><svg class="m" x="250" y="250" width="500" height="500" viewBox="${mark.viewBox}" fill="${mark.isStroked ? 'none' : 'currentColor'}">${mark.body}</svg></svg>`
