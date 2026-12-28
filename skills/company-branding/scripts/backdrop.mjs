// The company's mark, faint, behind the chat in the desktop and mobile apps.
import { readable } from './color.mjs'
import { STRENGTH } from './palette.mjs'

const fail = message => { throw new Error(message) }

const shapes = {
  path: ['d'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], polygon: ['points'], polyline: ['points'], g: [],
}
const paint = ['fill', 'stroke', 'fill-rule', 'clip-rule', 'opacity', 'fill-opacity', 'stroke-opacity',
  'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'transform']

/** Read plain shapes only. Write fresh tags, so nothing we didn't read goes into the scene. */
export function readMark(svg, notes = []) {
  const dropped = new Set()
  const skip = what => { dropped.add(what); return '' }
  const source = svg.trimEnd().replace(/<!--[\s\S]*?-->/g, () => skip('comments'))
    .replace(/^\s*<\?xml\s+[^<>]*\?>/, () => skip('XML declaration')).trimEnd()
  const tags = /\s*<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*(\/?)>/y
  const stack = []
  let viewBox, body = '', ink, count = 0
  while (tags.lastIndex < source.length) {
    const tag = tags.exec(source) ?? fail('use plain shapes with quoted attributes and no text or markup')
    const [, close, name, attrs, short] = tag
    if (close) {
      if (attrs || short || stack.pop() !== name) fail('mismatched SVG closing tag')
      if (name !== 'svg') body += `</${name}>`
      continue
    }
    if (!stack.length && (name !== 'svg' || viewBox)) fail('must be one SVG')
    if (stack.length && !['svg', 'g'].includes(stack.at(-1))) fail('put shapes inside a group')
    if (name === 'title' || name === 'desc') {
      if (!short) {
        const end = new RegExp(`^[^<]*</${name}\\s*>`).exec(source.slice(tags.lastIndex)) ?? fail('use a plain text SVG title or description')
        tags.lastIndex += end[0].length
      }
      skip(name)
      continue
    }
    const root = name === 'svg' && !stack.length
    if (!root && !Object.hasOwn(shapes, name)) fail(`use plain shapes, without <${name}>`)
    const out = new Map()
    for (const [, key, , raw] of attrs.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) {
      const value = raw.trim().replace(/\s+/g, ' ')
      // Icon sets add these, and none of them draws anything.
      if (/^(?:id|class|role|focusable|xml:space|aria-[a-z]+|data-[\w-]+)$/.test(key) || (root && ['xmlns', 'xmlns:xlink', 'width', 'height', 'version', 'preserveAspectRatio'].includes(key))) { skip(key); continue }
      if (root && key === 'viewBox') {
        const box = value.split(/[ ,]+/).map(Number)
        if (viewBox || box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) fail('invalid SVG viewBox')
        viewBox = box.join(' ')
        continue
      }
      if (out.has(key) || !(paint.includes(key) || (!root && shapes[name].includes(key)))) fail(`use plain shapes without the attribute "${key}"`)
      if (key === 'fill' || key === 'stroke') {
        if (!/^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d., %+-]+\))$/i.test(value)) fail(`use a plain colour for ${key}`)
        out.set(key, value.toLowerCase() === 'none' ? 'none' : 'currentColor')
      } else {
        const allowed = key === 'transform' ? /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\s*\([0-9eE., +\-]+\)[ ,]*)+$/
          : key === 'd' ? /^[MmZzLlHhVvCcSsQqTtAa0-9eE., +\-]+$/ : /^[a-zA-Z0-9., %+\-]+$/
        if (!allowed.test(value)) fail(`invalid SVG ${key}`)
        out.set(key, value)
      }
    }
    const attributes = [...out].map(([k, v]) => ` ${k}="${v}"`).join('')
    if (root) {
      if (!viewBox) fail('the SVG needs a viewBox')
      ink = (out.has('fill') ? attributes : ' fill="currentColor"' + attributes).trim()
    } else {
      body += `<${name}${attributes}${short}>`
      if (name !== 'g') count++
    }
    if (!short) stack.push(name)
  }
  if (stack.length || !count) fail('the SVG is empty or unfinished')
  if (body.length > 40_000) fail('use at most 40,000 characters of shapes')
  if (dropped.size) notes.push(`logo.mark uses its viewBox and shapes only. Left out: ${[...dropped].join(', ')}.`)
  return { viewBox, body, paint: ink }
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
