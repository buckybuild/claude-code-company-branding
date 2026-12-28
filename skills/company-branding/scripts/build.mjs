#!/usr/bin/env node
// Builds a company's Claude Code look from its brand file. No packages needed; Node 20 or later.
//   node build.mjs <brand.json> --out <folder> [--make-colors <path to make-colors.js>]
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { readMark, sceneOf } from './backdrop.mjs'
import { isHex } from './color.mjs'
import { appDefinition, messageInputs, terminalTheme } from './palette.mjs'
import { preview } from './preview.mjs'

const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'template')
const PHASES = ['requesting', 'thinking', 'tool-input', 'tool-use', 'responding']

const fail = message => { throw new Error(message) }

export function readBrand(path) {
  const brand = JSON.parse(readFileSync(path, 'utf8'))
  if (typeof brand.name !== 'string' || !brand.name.trim()) fail('name: give the company name')
  brand.slug ??= brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!/^[a-z0-9]([a-z0-9-]{0,50}[a-z0-9])?$/.test(brand.slug)) fail(`slug: "${brand.slug}" must be lowercase letters, digits and hyphens`)
  const colors = [['primary', brand.primary], ...(brand.accent ? [['accent', brand.accent]] : [])]
  for (const place of ['terminal', 'app'])
    for (const mode of ['dark', 'light'])
      for (const [key, value] of Object.entries(brand[place]?.[mode] ?? {})) colors.push([`${place}.${mode}.${key}`, value])
  for (const [key, value] of colors) if (!isHex(value)) fail(`${key}: "${value}" must be a six-digit hex colour such as #0B6E4F`)

  brand.words ??= {}
  for (const [phase, list] of Object.entries(brand.words)) {
    if (![...PHASES, 'working', 'done'].includes(phase)) fail(`words.${phase}: use ${[...PHASES, 'working', 'done'].join(', ')}`)
    if (!Array.isArray(list) || list.length === 0 || list.some(w => typeof w !== 'string' || !w.trim() || w.length > 32)) fail(`words.${phase}: give a list of words, each 32 characters or fewer`)
  }
  brand.logo ??= {}
  for (const key of ['onDark', 'onLight']) {
    if (!brand.logo[key]) continue
    const file = resolve(dirname(path), brand.logo[key])
    if (!existsSync(file)) fail(`logo.${key}: no file at ${file}`)
    const bytes = readFileSync(file)
    if (bytes.toString('latin1', 1, 4) !== 'PNG') fail(`logo.${key}: must be a PNG`)
    if (bytes.length > 200_000) fail(`logo.${key}: must be under 200 KB; 400 pixels wide is plenty`)
    brand.logo[key] = { file, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
  }
  if (brand.logo.mark) {
    const file = resolve(dirname(path), brand.logo.mark)
    if (!existsSync(file)) fail(`logo.mark: no file at ${file}`)
    brand.logo.mark = readMark(readFileSync(file, 'utf8'))
  }
  const rows = brand.logo.rows ?? 3
  const shape = brand.logo.onDark ?? brand.logo.onLight
  // A terminal cell is about twice as tall as it is wide.
  brand.logo.size = { rows, columns: brand.logo.columns ?? (shape ? Math.min(48, Math.max(2, Math.round((rows * 2 * shape.width) / shape.height))) : 0) }
  return brand
}

/** The desktop and mobile colours, on the widest surface steps that raise the fewest contrast warnings. */
async function appColors(brand, helper, themes) {
  const { makeColors } = await import(pathToFileURL(resolve(helper)))
  let best
  for (const step of [1, 0.8, 0.6, 0.4]) {
    const made = makeColors(appDefinition(brand, step))
    if (!best || made.problems.length < best.problems.length) best = made
  }
  const blocked = best.problems.find(p => p.startsWith("Desktop won't paint"))
  if (blocked) fail(blocked)
  best.theme.inputs ??= {}
  for (const mode of ['light', 'dark']) best.theme.inputs[mode] = { ...best.theme.inputs[mode], ...messageInputs(brand, mode, themes[mode].overrides) }
  return best
}

function copyTemplate(from, to, fill) {
  mkdirSync(to, { recursive: true })
  for (const name of readdirSync(from)) {
    const source = join(from, name)
    if (statSync(source).isDirectory()) copyTemplate(source, join(to, name), fill)
    else writeFileSync(join(to, name), fill(readFileSync(source, 'utf8')))
  }
}

export async function build(brandPath, out, helper) {
  const brand = readBrand(brandPath)
  const plugin = `${brand.slug}-look`
  const folder = join(resolve(out), plugin)
  const themes = { dark: terminalTheme(brand, 'dark'), light: terminalTheme(brand, 'light') }
  const app = helper ? await appColors(brand, helper, themes) : null

  copyTemplate(TEMPLATE, folder, text => text.replaceAll('__PLUGIN__', plugin).replaceAll('__SLUG__', brand.slug).replaceAll('__NAME__', brand.name))
  mkdirSync(join(folder, '.claude-plugin'), { recursive: true })
  mkdirSync(join(folder, 'themes'), { recursive: true })
  mkdirSync(join(folder, 'assets'), { recursive: true })

  const json = value => JSON.stringify(value, null, 2) + '\n'
  writeFileSync(join(folder, '.claude-plugin/plugin.json'), json({
    name: plugin, displayName: `${brand.name} look`, version: brand.version ?? '0.1.0',
    description: `Claude Code in ${brand.name}'s colours, with its logo, message blocks and status line.`,
    author: { name: brand.name },
    ...(brand.license ? { license: brand.license } : {}),
    types: './types/index.d.ts',
  }))
  for (const mode of ['dark', 'light'])
    writeFileSync(join(folder, `themes/${brand.slug}${mode === 'light' ? '-light' : ''}.json`), json({ name: `${brand.name}${mode === 'light' ? ' light' : ''}`, base: mode, overrides: themes[mode].overrides }))
  for (const key of ['onDark', 'onLight']) if (brand.logo[key]) copyFileSync(brand.logo[key].file, join(folder, `assets/logo-${key === 'onDark' ? 'on-dark' : 'on-light'}.png`))

  writeFileSync(join(folder, 'hooks/brand.ts'), `// Written by Company Branding from ${brand.name}'s brand file. Change that file and build again.
import type { ThemeColors } from 'claude-code'

export const BRAND = ${JSON.stringify({
    name: brand.name, slug: brand.slug, letters: brand.logo.letters ?? [], size: brand.logo.size,
    logo: { dark: !!brand.logo.onDark, light: !!brand.logo.onLight }, words: brand.words,
  }, null, 2)} as {
  name: string
  slug: string
  letters: string[]
  size: { rows: number; columns: number }
  logo: { dark: boolean; light: boolean }
  words: Partial<Record<string, string[]>>
}

/** Desktop and mobile colours; null when the look was built for the terminal alone. */
export const APP_COLORS = ${app ? JSON.stringify(app.theme) : 'null'} as unknown as ThemeColors | null

/** The mark behind the chat in the apps; null without one. */
export const SCENE: string | null = ${app && brand.logo.mark ? JSON.stringify(sceneOf(brand)) : 'null'}
`)
  const page = join(resolve(out), `${plugin}-preview.html`)
  writeFileSync(page, preview(brand, themes))
  return { plugin, folder, page, themes, app }
}

// Node gives this file's real path, so a plugin folder reached through a link has to be resolved too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [brandPath, ...rest] = process.argv.slice(2)
  const option = name => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1] }
  if (!brandPath) { console.error('Usage: node build.mjs <brand.json> --out <folder> [--make-colors <make-colors.js>]'); process.exit(1) }
  try {
    const made = await build(brandPath, option('--out') ?? 'out', option('--make-colors'))
    console.log(`Plugin:  ${made.folder}\nPreview: ${made.page}`)
    for (const mode of ['dark', 'light']) console.log(`${mode}: lowest text contrast ${made.themes[mode].lowest.toFixed(1)}:1`)
    for (const f of [...made.themes.dark.fixes, ...made.themes.light.fixes]) console.log(`  moved ${f.mode} ${f.name} from ${f.from} to ${f.to} so it can be read`)
    if (made.app) { console.log(`Desktop and mobile: included, ${made.app.problems.length} contrast notes`); made.app.problems.forEach(p => console.log(`  ${p}`)) }
    else console.log('Desktop and mobile: left out. Pass --make-colors to include them.')
  } catch (error) { console.error(`Can't build: ${error.message}`); process.exit(1) }
}
