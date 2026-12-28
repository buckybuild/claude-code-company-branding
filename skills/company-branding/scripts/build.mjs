#!/usr/bin/env node
// Builds a company's Claude Code look from its brand file. No packages needed; Node 20 or later.
//   node build.mjs <brand.json> --out <folder> [--make-colors <path to make-colors.js>] [--json]
//   node build.mjs <brand.json> --repo <repository> [--theme dark|light] [--json]
//   node build.mjs <brand.json> --check [--json]
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { sceneOf } from './backdrop.mjs'
import { BrandError, readBrand } from './brand.mjs'
import { soundOf, styleOf } from './desktop.mjs'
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
      for (const version of readdirSync(skills)) for (const copy of readdirSync(join(skills, version))) {
        const file = join(skills, version, copy, 'plugin-authoring', 'make-colors.js')
        if (existsSync(file) && isMine(file)) found.push([statSync(file).mtimeMs, file])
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

function copyTemplate(from, to, fill) {
  mkdirSync(to, { recursive: true })
  for (const name of readdirSync(from)) {
    const source = join(from, name)
    if (statSync(source).isDirectory()) copyTemplate(source, join(to, name), fill)
    else writeFileSync(join(to, name), fill(readFileSync(source, 'utf8')))
  }
}

export async function build(brandPath, out, helper, { pages = out, isInRepo = false } = {}) {
  const brand = readBrand(brandPath)
  const plugin = `${brand.slug}-look`
  const folder = join(resolve(out), plugin)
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

  // A file the last build wrote and this one doesn't would stay on.
  for (const part of ['themes', 'assets']) rmSync(join(folder, part), { recursive: true, force: true })
  copyTemplate(TEMPLATE, folder, text => text.replaceAll('__PLUGIN__', plugin).replaceAll('__SLUG__', brand.slug).replaceAll('__NAME__', brand.name))
  writeFileSync(join(folder, 'README.md'), readme(brand, plugin, has, app !== null, isInRepo))
  mkdirSync(join(folder, '.claude-plugin'), { recursive: true })
  mkdirSync(join(folder, 'themes'), { recursive: true })
  mkdirSync(join(folder, 'assets'), { recursive: true })

  const json = value => JSON.stringify(value, null, 2) + '\n'
  writeFileSync(join(folder, '.claude-plugin/plugin.json'), json({
    name: plugin, displayName: `${brand.name} look`, version: brand.version,
    description: `Claude Code in ${brand.name}'s colours.`,
    author: { name: brand.name },
    ...(brand.license ? { license: brand.license } : {}),
    types: './types/index.d.ts',
    userConfig: Object.fromEntries(Object.entries(SWITCHES).filter(([key]) => has[key]).map(([key, [title, description]]) => [key, { type: 'boolean', title, description, default: true }])),
  }))
  for (const mode of ['dark', 'light'])
    writeFileSync(join(folder, `themes/${brand.slug}${mode === 'light' ? '-light' : ''}.json`), json({ name: `${brand.name}${mode === 'light' ? ' light' : ''}`, base: mode, overrides: themes[mode].overrides }))
  for (const key of ['onDark', 'onLight']) if (brand.parts.logo && brand.logo[key]) copyFileSync(brand.logo[key].file, join(folder, `assets/logo-${key === 'onDark' ? 'on-dark' : 'on-light'}.png`))

  writeFileSync(join(folder, 'hooks/brand.ts'), `// Written by Company Branding from ${brand.name}'s brand file. Change that file and build again.
import type { ThemeColors, ThemeSound, ThemeStyle } from 'claude-code'

export const BRAND = ${JSON.stringify({
    name: brand.name, slug: brand.slug, letters: brand.logo.letters ?? [], size: brand.logo.size,
    logo: { dark: !!brand.logo.onDark, light: !!brand.logo.onLight }, words: brand.words, statusLine: brand.statusLine, has,
  }, null, 2)} as {
  name: string
  slug: string
  letters: string[]
  size: { rows: number; columns: number }
  logo: { dark: boolean; light: boolean }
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
  const page = join(resolve(pages), `${plugin}-preview.html`)
  writeFileSync(page, preview(brand, themes, app, scene))
  return { plugin, folder, page, themes, app, has }
}

/**
 * Puts the look in a repository, where Claude Code loads it for everyone who opens and trusts it.
 * `theme` also picks the terminal theme for them all, over each person's own choice.
 */
export async function setUp(brandPath, repo, helper, theme) {
  const root = resolve(repo)
  if (!existsSync(root)) fail(`no folder at ${root}`)
  if (theme !== undefined && !['dark', 'light'].includes(theme)) fail('--theme must be dark or light')
  const brand = readBrand(brandPath)
  const skills = join(root, '.claude/skills')
  const folder = join(skills, `${brand.slug}-look`)
  if (existsSync(folder) && !(existsSync(join(folder, 'hooks/brand.ts')) && readFileSync(join(folder, 'hooks/brand.ts'), 'utf8').startsWith('// Written by Company Branding'))) fail(`${folder} is there already and isn't a look built here; give the brand another slug`)

  // Read the settings before anything is written, so a file that can't be read stops it all.
  const settingsPath = join(root, '.claude/settings.json')
  let settings
  if (theme) {
    try { settings = existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, 'utf8')) : {} } catch { fail(`${settingsPath} is not valid JSON, so the theme can't be added`) }
    const wanted = `custom:${brand.slug}-look:${brand.slug}${theme === 'light' ? '-light' : ''}`
    if (settings.theme && !settings.theme.startsWith(`custom:${brand.slug}-look:`)) fail(`${settingsPath} already sets the theme "${settings.theme}"`)
    settings.theme = wanted
  }

  const made = await build(brandPath, skills, helper, { pages: mkdtempSync(join(tmpdir(), 'company-branding-')), isInRepo: true })
  // The repository's own test runner would pick these up, and can't run them.
  rmSync(join(folder, 'tests'), { recursive: true, force: true })
  // Claude Code may write its types here for an editor.
  writeFileSync(join(folder, '.gitignore'), '.claude-plugin/types/\ntsconfig.json\n')
  if (settings) writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n')

  const files = ['.claude-plugin/plugin.json', 'hooks/brand.ts'].map(file => join(folder, file))
  if (settings) files.push(settingsPath)
  // The brand file too, or the next person can't change the look.
  const brandAt = realpathSync(brandPath)
  if (brandAt.startsWith(realpathSync(root) + sep)) files.push(brandAt)
  const git = spawnSync('git', ['-C', root, 'check-ignore', ...files], { encoding: 'utf8' })
  const isGit = !git.error && git.status !== 128
  return { ...made, settings: settings ? settingsPath : null, isGit, ignored: isGit ? git.stdout.trim().split('\n').filter(Boolean) : [] }
}

// Node gives this file's real path, so a plugin folder reached through a link has to be resolved too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [brandPath, ...rest] = process.argv.slice(2)
  const option = name => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1] }
  const isJson = rest.includes('--json')
  const say = (data, lines) => console.log(isJson ? JSON.stringify(data, null, 2) : lines.join('\n'))
  if (!brandPath || brandPath.startsWith('--')) {
    console.error('Usage:\n  node build.mjs <brand.json> --check [--json]\n  node build.mjs <brand.json> --repo <repository> [--theme dark|light] [--make-colors <make-colors.js>] [--json]\n  node build.mjs <brand.json> --out <folder> [--make-colors <make-colors.js>] [--json]')
    process.exit(1)
  }
  try {
    if (rest.includes('--check')) {
      const brand = readBrand(brandPath)
      say({ ok: true, plugin: `${brand.slug}-look` }, [`${brandPath} is fine.`])
    } else {
      const helper = option('--make-colors') ?? findHelper()
      const repo = option('--repo')
      if (rest.includes('--repo') && !repo) fail('--repo needs a folder')
      const made = repo ? await setUp(brandPath, repo, helper, option('--theme')) : await build(brandPath, option('--out') ?? 'out', helper)
      const moved = [...made.themes.dark.fixes, ...made.themes.light.fixes]
      const parts = Object.keys(made.has).filter(key => made.has[key])
      say({ ok: true, folder: made.folder, preview: made.page, parts, moved, ...(repo && { repo: { settings: made.settings, isGit: made.isGit, ignored: made.ignored } }), desktop: made.app ? { included: true, notes: made.app.problems } : { included: false } }, [
        `Plugin:  ${made.folder}`, `Preview: ${made.page}`,
        ...(made.settings ? [`Theme:   set for everyone in ${made.settings}`] : []),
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
    else console.error(`${problems.length} to fix:\n${problems.map(p => `  ${p.field}: ${p.message}`).join('\n')}`)
    process.exit(1)
  }
}
