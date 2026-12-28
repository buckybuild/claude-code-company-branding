#!/usr/bin/env node
// Builds a company's Claude Code look from its brand file. No packages needed; Node 20 or later.
//   node build.mjs <brand.json> --out <folder> [--make-colors <path to make-colors.js>] [--json]
//   node build.mjs <brand.json> --repo <repository> [--json]
//   node build.mjs <brand.json> --check [--json]
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { sceneOf } from './backdrop.mjs'
import { BrandError, readBrand } from './brand.mjs'
import { soundOf, styleOf } from './desktop.mjs'
import { install } from './install.mjs'
import { appDefinition, messageInputs, terminalTheme } from './palette.mjs'
import { preview } from './preview.mjs'
import { readme } from './readme.mjs'

export { readBrand }

const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'template')

/** What each person can switch off for themselves, by the key `register` reads. */
const SWITCHES = {
  logo: ['Start screen logo', 'Show the logo on the terminal start screen'],
  messages: ['Coloured messages', 'Show messages in brand colours and blocks'],
  statusLine: ['Status line', 'Show the status line in the terminal'],
  cost: ['Cost', 'Show the estimated cost in the status line'],
  background: ['Background mark', 'Show the mark behind the chat in the apps'],
  animation: ['Movement', 'Let the background mark move'],
  words: ['Working words', "Use the company's working words"],
  font: ['Message font', "Use the company's message font in the desktop app"],
  sound: ['Sounds', 'Offer sounds in the desktop app'],
}

const fail = message => { throw new Error(message) }

/** `make-colors.js` as Claude Code unpacks it for this person, or undefined. It is code that will run, so only their own copy counts. */
export function findHelper(roots = ['/private/tmp', '/tmp', tmpdir()]) {
  const me = process.getuid?.()
  if (me === undefined) return undefined
  const found = []
  const isMine = path => { const s = lstatSync(path); return s.uid === me && !s.isSymbolicLink() && (s.mode & 0o022) === 0 }
  for (const root of new Set(roots)) {
    try {
      const home = join(root, `claude-${me}`)
      if (!isMine(home)) continue
      const skills = join(home, 'bundled-skills')
      if (!isMine(skills)) continue
      for (const version of readdirSync(skills)) {
        const dir = join(skills, version)
        if (!isMine(dir) || !statSync(dir).isDirectory()) continue
        for (const copy of readdirSync(dir)) {
          const child = join(dir, copy)
          const skill = join(child, 'plugin-authoring')
          const file = join(skill, 'make-colors.js')
          if (isMine(child) && existsSync(skill) && isMine(skill) && existsSync(file) && isMine(file) && statSync(file).isFile())
            found.push([statSync(file).mtimeMs, file])
        }
      }
    } catch {
      // Nothing unpacked here.
    }
  }
  return found.sort((a, b) => b[0] - a[0])[0]?.[1]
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
  for (const mode of ['light', 'dark']) best.theme.inputs[mode] = { ...best.theme.inputs[mode], ...(brand.parts.messages && messageInputs(brand, mode, themes[mode].overrides)) }
  return best
}

async function prepare(brandPath, helper) {
  const brand = readBrand(brandPath)
  const plugin = `${brand.slug}-look`
  const themes = { dark: terminalTheme(brand, 'dark'), light: terminalTheme(brand, 'light') }
  const app = helper ? await appColors(brand, helper, themes) : null

  const scene = app && brand.parts.background && brand.logo.mark ? sceneOf(brand) : null
  const style = app ? styleOf(brand) : null
  const sound = app ? soundOf(brand) : null
  const has = {
    logo: brand.parts.logo, messages: brand.parts.messages, statusLine: brand.parts.statusLine,
    cost: brand.parts.statusLine && brand.statusLine.includes('cost'),
    background: scene !== null, animation: scene !== null && brand.background.animation !== 'none',
    words: brand.parts.words && Object.keys(brand.words).length > 0, font: style !== null, sound: sound !== null,
  }

  const lowest = { dark: themes.dark.lowest, light: themes.light.lowest }
  const notes = [...brand.notes, ...themes.dark.notes, ...themes.light.notes]
  return { brand, plugin, themes, app, scene, style, sound, has, lowest, notes }
}

export async function build(brandPath, out, helper, isInRepo = false) {
  const made = await prepare(brandPath, helper)
  const { brand, plugin, themes, app, scene, style, sound, has } = made
  const files = new Map()
  const template = ['hooks/hooks.json', 'hooks/look.ts', 'hooks/register.tsx', 'types/index.d.ts']
  if (!isInRepo) template.push('tests/look.test.tsx')
  for (const file of template) {
    const text = readFileSync(join(TEMPLATE, file), 'utf8')
    files.set(file, text.replaceAll("'__PLUGIN__'", () => JSON.stringify(plugin)))
  }
  if (isInRepo) files.set('.gitignore', '.claude-plugin/types/\ntsconfig.json\n')
  files.set('README.md', readme(brand, plugin, has, app !== null, isInRepo))
  const json = value => JSON.stringify(value, null, 2) + '\n'
  files.set('.claude-plugin/plugin.json', json({
    name: plugin, displayName: `${brand.name} look`, version: brand.version,
    description: `Claude Code in ${brand.name}'s colours.`,
    author: { name: brand.name },
    ...(brand.license ? { license: brand.license } : {}),
    types: './types/index.d.ts',
    userConfig: Object.fromEntries(Object.entries(SWITCHES).filter(([key]) => has[key]).map(([key, [title, description]]) => [key, { type: 'boolean', title, description, default: true }])),
  }))
  for (const mode of ['dark', 'light'])
    files.set(`themes/${brand.slug}${mode === 'light' ? '-light' : ''}.json`, json({ name: `${brand.name}${mode === 'light' ? ' light' : ''}`, base: mode, overrides: themes[mode].overrides }))
  const logo = {}
  if (has.logo) for (const mode of ['dark', 'light']) {
    const picture = brand.logo[mode === 'dark' ? 'onDark' : 'onLight']
    if (!picture) continue
    logo[mode] = picture.size
    files.set(`assets/logo-on-${mode}.png`, picture.bytes)
  }

  files.set('hooks/brand.ts', `// Written by Company Branding. Change the brand file and build again.
import type { ThemeColors, ThemeSound, ThemeStyle } from 'claude-code'

export const BRAND = ${JSON.stringify({
    name: brand.name, slug: brand.slug, logo, has,
    letters: has.logo ? brand.logo.letters ?? [] : [], words: has.words ? brand.words : {}, statusLine: has.statusLine ? brand.statusLine : [],
  }, null, 2)} as {
  name: string
  slug: string
  letters: string[]
  logo: Partial<Record<'dark' | 'light', { rows: number; columns: number }>>
  words: Partial<Record<string, string[]>>
  statusLine: ('folder' | 'branch' | 'context' | 'cost')[]
  /** The parts this look was built with. Each person can switch one off, never on. */
  has: Record<'logo' | 'messages' | 'statusLine' | 'cost' | 'background' | 'animation' | 'words' | 'font' | 'sound', boolean>
}

/** Desktop and mobile colours; null when the look was built for the terminal alone. */
export const APP_COLORS = ${app ? JSON.stringify(app.theme) : 'null'} as unknown as ThemeColors | null

/** The mark behind the chat in the apps; null without one. */
export const SCENE: string | null = ${JSON.stringify(scene)}

/** The desktop app's message type and sounds; null where the brand sets none. */
export const STYLE = ${JSON.stringify(style)} as unknown as ThemeStyle | null
export const SOUND = ${JSON.stringify(sound)} as unknown as ThemeSound | null
`)
  const pages = isInRepo ? mkdtempSync(join(tmpdir(), 'company-branding-')) : undefined
  const placed = install(resolve(out), brand, plugin, files, preview(brand, themes, app, scene), isInRepo, pages)
  return { ...made, ...placed }
}

export const setUp = (brandPath, repo, helper) => build(brandPath, repo, helper, true)

const safe = value => String(value).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

// Node gives this file's real path, so a plugin folder reached through a link has to be resolved too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [brandPath, ...rest] = process.argv.slice(2)
  const option = name => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1] }
  const isJson = rest.includes('--json')
  const say = (data, lines) => console.log(isJson ? JSON.stringify(data, null, 2) : lines.map(safe).join('\n'))
  const removed = process.argv.slice(2).some(arg => arg === '--theme' || arg.startsWith('--theme='))
  if (!removed && (!brandPath || brandPath.startsWith('--'))) {
    console.error('Usage:\n  node build.mjs <brand.json> --check [--json]\n  node build.mjs <brand.json> --repo <repository> [--make-colors <make-colors.js>] [--json]\n  node build.mjs <brand.json> --out <folder> [--make-colors <make-colors.js>] [--json]')
    process.exit(1)
  }
  try {
    if (removed) fail('--theme was removed. Each person picks a theme with /theme.')
    const helper = option('--make-colors') ?? findHelper()
    if (rest.includes('--check')) {
      const { plugin, lowest, notes, app } = await prepare(brandPath, helper)
      say({ ok: true, plugin, lowest, notes, desktop: app ? { included: true, notes: app.problems } : { included: false } }, [`${brandPath} is fine.`, ...notes])
    } else {
      const repo = option('--repo')
      if (rest.includes('--repo') && !repo) fail('--repo needs a folder')
      const made = repo ? await setUp(brandPath, repo, helper) : await build(brandPath, option('--out') ?? 'out', helper)
      const moved = [...made.themes.dark.fixes, ...made.themes.light.fixes]
      const parts = Object.keys(made.has).filter(key => made.has[key])
      say({ ok: true, folder: made.folder, preview: made.page, parts, moved, lowest: made.lowest, notes: made.notes, ...(repo && { repo: { isGit: made.isGit, ignored: made.ignored, gitError: made.gitError } }), desktop: made.app ? { included: true, notes: made.app.problems } : { included: false } }, [
        `Plugin:  ${made.folder}`, `Preview: ${made.page}`,
        ...made.notes, ...(made.gitError ? [`WARNING: git failed: ${made.gitError}`] : []),
        ...(made.ignored?.length ? ['', 'WARNING: git ignores these files, so nobody else would get them:', ...made.ignored.map(file => `  ${file}`), ''] : []), `Parts:   ${parts.join(', ')}`,
        ...['dark', 'light'].map(mode => `${mode}: lowest text contrast ${made.themes[mode].lowest.toFixed(1)}:1`),
        ...moved.map(f => `  moved ${f.mode} ${f.name} from ${f.from} to ${f.to} so it can be read`),
        ...(made.app
          ? [`Desktop and mobile: included, ${made.app.problems.length} contrast notes`, ...made.app.problems.map(p => `  ${p}`)]
          : ['', 'WARNING: this look covers the terminal alone.', "The desktop and mobile apps need make-colors.js, which comes with Claude Code and can't be included here.", "In Claude Code, ask Claude to load its plugin-authoring skill, then build again: this script finds the file by itself."]),
      ])
    }
  } catch (error) {
    const problems = error instanceof BrandError ? error.problems : [{ field: 'build', message: error.message }]
    if (isJson) console.log(JSON.stringify({ ok: false, problems }, null, 2))
    else console.error(`${problems.length} to fix:\n${problems.map(p => `  ${safe(p.field)}: ${safe(p.message)}`).join('\n')}`)
    process.exit(1)
  }
}
