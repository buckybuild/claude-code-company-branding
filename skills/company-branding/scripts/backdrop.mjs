// The company's mark, faint, behind the chat in the desktop and mobile apps.
import { readable } from './color.mjs'
import { STRENGTH } from './palette.mjs'

const fail = message => { throw new Error(message) }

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
  // Line drawings often set their stroke once, on the outer tag.
  const lines = [...open.matchAll(/\s(stroke-width|stroke-linecap|stroke-linejoin|fill-rule)="([\w.]+)"/g)].map(([, name, value]) => ` ${name}="${value}"`).join('')
  const stroke = /\sstroke="(?!none")/.test(open) ? ' stroke="currentColor"' : ''
  return { viewBox, body, paint: `fill="${/\sfill="none"/.test(open) ? 'none' : 'currentColor'}"${stroke}${lines}` }
}

const MOVES = {
  none: '',
  drift: '@keyframes k{from{transform:translateY(-8px)}to{transform:translateY(8px)}}.a{animation:k 16s ease-in-out infinite alternate}',
  breathe: '@keyframes k{from{opacity:1}to{opacity:.55}}.a{animation:k 9s ease-in-out infinite alternate}',
}

/**
 * The mark's place in the window. A scene can't see whether the sidebar is open, so it can't centre on the
 * chat alone. The bottom corner stays above the message box.
 */
export function sceneOf(brand) {
  const { logo: { mark }, background: { position, size, opacity, animation } } = brand
  const strength = STRENGTH[brand.strength].mark
  const side = size * 10
  const [align, x, y] = {
    center: ['xMidYMid', (1000 - side) / 2, (1000 - side) / 2],
    'top-right': ['xMaxYMin', 960 - side, 70],
    'bottom-right': ['xMaxYMax', 960 - side, Math.max(0, 870 - side)],
  }[position]
  // A pale brand colour would vanish on a light page.
  const ink = readable(brand.primary, ['#FFFFFF'], '#000000', 3)
  const share = percent => +(percent / 100).toFixed(3)
  const still = animation === 'none' ? '' : `${MOVES[animation]}@media (prefers-reduced-motion:reduce){.a{animation:none}}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="${align} meet"><style>.m{color:${ink};opacity:${share(opacity ?? strength.light)}}@media (prefers-color-scheme:dark){.m{color:#fff;opacity:${share(opacity ?? strength.dark)}}}${still}</style><g class="m"><g class="a"><svg x="${x}" y="${y}" width="${side}" height="${side}" viewBox="${mark.viewBox}" ${mark.paint}>${mark.body}</svg></g></g></svg>`
}
