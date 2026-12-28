// Reads a brand file and reports everything wrong with it at once. brand.schema.json holds the rules.
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { readMark } from './backdrop.mjs'

export const SCHEMA = JSON.parse(readFileSync(new URL('../brand.schema.json', import.meta.url), 'utf8'))

const typeOf = value => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value)
const list = values => values.map(v => JSON.stringify(v)).join(', ')

/** How many letters apart two words are. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
const nearest = (word, known) => known.map(k => [distance(word.toLowerCase(), k.toLowerCase()), k]).filter(([d, k]) => d <= Math.max(2, k.length / 3)).sort((x, y) => x[0] - y[0])[0]?.[1]

/** The part of JSON Schema that brand.schema.json uses. */
export function check(value, rule, at = '') {
  const field = at || 'the file'
  const bad = message => [{ field, message }]
  if (rule.enum) return rule.enum.includes(value) ? [] : bad(`${JSON.stringify(value)} is not a choice; use ${list(rule.enum)}`)
  const type = typeOf(value)
  if (rule.type && !(type === rule.type || (rule.type === 'integer' && Number.isInteger(value)))) return bad(`must be ${/^[aeiou]/.test(rule.type) ? 'an' : 'a'} ${rule.type}, not ${type}`)
  if (type === 'string') {
    if (/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(value)) return bad('use one line without control characters')
    if (value.length < (rule.minLength ?? 0) || (rule.pattern && !new RegExp(rule.pattern).test(value))) return bad(`${JSON.stringify(value)} doesn't fit. ${rule.description ?? 'Give some text'}`)
    if (value.length > (rule.maxLength ?? Infinity)) return bad(`must be ${rule.maxLength} characters or fewer`)
  }
  if (type === 'number' && (value < (rule.minimum ?? -Infinity) || value > (rule.maximum ?? Infinity))) return bad(`${value} must be from ${rule.minimum} to ${rule.maximum}`)
  if (type === 'array') {
    if (value.length < (rule.minItems ?? 0)) return bad('give at least one')
    if (value.length > (rule.maxItems ?? Infinity)) return bad(`give ${rule.maxItems} or fewer`)
    if (rule.uniqueItems && new Set(value).size < value.length) return bad('names one thing twice')
    return value.flatMap((item, i) => check(item, rule.items, `${at}[${i}]`))
  }
  if (type === 'object') {
    const known = Object.keys(rule.properties)
    const path = key => (at ? `${at}.${key}` : key)
    return [
      ...(rule.required ?? []).filter(key => !(key in value)).map(key => ({ field: path(key), message: `is required. ${rule.properties[key].description}` })),
      ...Object.entries(value).flatMap(([key, item]) => {
        if (known.includes(key)) return check(item, rule.properties[key], path(key))
        const meant = nearest(key, known)
        return [{ field: path(key), message: `is not a field${meant ? `; did you mean "${meant}"?` : `; use ${known.filter(k => k !== '$schema').join(', ')}`}` }]
      }),
    ]
  }
  return []
}

export class BrandError extends Error {
  constructor(problems) {
    super(problems.map(p => `${p.field}: ${p.message}`).join('\n'))
    this.problems = problems
  }
}

/** The brand with every default filled in. Throws a BrandError that lists every problem. */
export function readBrand(path) {
  let brand
  try {
    if (!statSync(path).isFile()) throw new Error('must be a regular file')
    brand = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new BrandError([{ field: 'the file', message: error.code === 'ENOENT' ? `no file at ${resolve(path)}` : `is not valid JSON (${error.message})` }])
  }
  const problems = check(brand, SCHEMA)
  const isObject = typeOf(brand) === 'object'
  if (isObject && typeof brand.name === 'string' && brand.slug === undefined) {
    brand.slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 52).replace(/^-|-$/g, '')
    if (brand.slug) problems.push(...check(brand.slug, SCHEMA.properties.slug, 'slug'))
    if (!brand.slug && brand.name.trim()) problems.push({ field: 'slug', message: `can't be made from "${brand.name}"; give one, such as "acme"` })
  }

  const logo = isObject && typeOf(brand.logo) === 'object' ? { ...brand.logo } : {}
  if (brand?.parts?.logo === false) {
    delete logo.onDark
    delete logo.onLight
  }
  if (brand?.parts?.background === false) delete logo.mark
  const sources = [resolve(path)]
  const notes = []
  const file = (key, read) => {
    if (typeof logo[key] !== 'string' || problems.some(p => p.field === 'logo.' + key)) return
    const at = resolve(dirname(path), logo[key])
    try {
      const info = statSync(at, { throwIfNoEntry: false })
      if (!info) throw new Error(`no file at ${at}`)
      if (!info.isFile()) throw new Error('must be a regular file')
      if (info.size > 200_000) throw new Error('must be at most 200 KB')
      sources.push(at)
      logo[key] = read(readFileSync(at))
    } catch (error) {
      problems.push({ field: `logo.${key}`, message: error.message })
    }
  }
  for (const key of ['onDark', 'onLight'])
    file(key, bytes => {
      if (bytes.length < 33 || bytes.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452')
        throw new Error('must be a PNG with an IHDR header')
      const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
      if (!width || !height || width > 0x7fffffff || height > 0x7fffffff) throw new Error('invalid PNG dimensions')
      return { bytes, width, height }
    })
  file('mark', bytes => readMark(bytes.toString('utf8'), notes))
  if (problems.length) throw new BrandError(problems)

  // A terminal cell is about twice as tall as it is wide. Fit each picture separately.
  for (const key of ['onDark', 'onLight']) {
    const picture = logo[key]
    if (!picture) continue
    const wide = 2 * picture.width / picture.height
    const columns = logo.columns ?? Math.min(48, Math.max(2, Math.round((logo.rows ?? 3) * wide)))
    const rows = logo.rows ?? Math.min(12, Math.max(1, Math.round(columns / wide)))
    picture.size = { rows, columns }
    if (columns <= 2 || rows === 1 || Math.abs(columns / (rows * wide) - 1) > 0.25)
      notes.push(`logo.${key} may be hard to read at ${columns} columns by ${rows} ${rows === 1 ? 'row' : 'rows'}. Try a more compact logo or use letters.`)
  }
  return {
    version: '0.1.0', strength: 'balanced', contrast: 'standard', statusLine: SCHEMA.properties.statusLine.default,
    ...brand,
    sources, notes, logo, words: brand.words ?? {},
    parts: { logo: true, messages: true, statusLine: true, background: true, words: true, ...brand.parts },
    background: { position: 'center', size: 50, animation: 'none', ...brand.background },
    sound: brand.sound && { style: 'soft', on: ['done', 'ask', 'error'], ambience: 'none', ...brand.sound },
  }
}
