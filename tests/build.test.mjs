import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { contrast, readable } from '../skills/company-branding/scripts/color.mjs'
import { SCHEMA } from '../skills/company-branding/scripts/brand.mjs'
import { build, findHelper, readBrand, setUp } from '../skills/company-branding/scripts/build.mjs'
import { readMark, sceneOf } from '../skills/company-branding/scripts/backdrop.mjs'
import { CONTRAST, GROUND, messageInputs, terminalTheme } from '../skills/company-branding/scripts/palette.mjs'

const temp = () => mkdtempSync(join(tmpdir(), 'branding-'))
const brandFile = brand => { const path = join(temp(), 'brand.json'); writeFileSync(path, JSON.stringify(brand)); return path }

test('contrast matches the WCAG ends', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.equal(readable('#FFFFFF', ['#000000', '#FFFFFF'], '#FFFFFF'), null)
})

const TEXT = ['text', 'claude', 'inactive', 'subtle', 'success', 'warning', 'error', 'permission']
test('any brand colour gives text that reads on every block, in both modes', () => {
  for (const primary of ['#000000', '#FFFFFF', '#FFFF00', '#00FF00', '#0000FF', '#FF00FF', '#808080', '#C2410C', '#002883'])
    for (const strength of ['subtle', 'balanced', 'bold']) for (const [level, floor] of Object.entries(CONTRAST))
      for (const mode of ['dark', 'light']) {
        const { overrides: c } = terminalTheme({ name: 'x', primary, strength, contrast: level }, mode)
        for (const key of TEXT) for (const ground of [GROUND[mode], c.userMessageBackground, c.bashMessageBackgroundColor])
          assert.ok(contrast(c[key], ground) >= floor, `${primary} ${strength} ${level} ${mode} ${key} on ${ground}`)
      }
})

const problemsOf = brand => { try { readBrand(brandFile(brand)); return [] } catch (error) { return error.problems.map(p => `${p.field}: ${p.message}`) } }
test('a wrong brand file lists every problem at once, each with its field', () => {
  const said = problemsOf({ name: 'A', primry: '#112233', slug: '../up', strength: 'loud', statusLine: ['cost', 'cost'], font: { size: 90 }, words: { think: ['x'] }, logo: { onDark: 'no.png' } })
  for (const start of ['primary: is required', 'primry: is not a field; did you mean "primary"?', 'slug:', 'strength: "loud" is not a choice', 'statusLine: names one thing twice', 'font.size: 90 must be from 11 to 28', 'words.think: is not a field', 'logo.onDark: no file at'])
    assert.ok(said.some(line => line.startsWith(start)), `${start}\n${said.join('\n')}`)
  assert.equal(said.length, 8)
  assert.match(problemsOf({ name: '株式会社', primary: '#112233' })[0], /^slug: can't be made/)
  assert.match(problemsOf([])[0], /^the file: must be an object, not array/)
})

test('every field in the schema is in the guide', () => {
  const guide = readFileSync(new URL('../skills/company-branding/references/brand-file.md', import.meta.url), 'utf8')
  const paths = (rule, at) => Object.entries(rule.properties).flatMap(([key, r]) => (r.properties && !['terminal', 'app'].includes(key) ? paths(r, `${at}${key}.`) : [`${at}${key}`]))
  for (const path of paths(SCHEMA, '')) assert.ok(guide.includes(`\`${path}`), path)
})

test('every example passes the check and builds', async () => {
  const root = new URL('../examples/', import.meta.url).pathname
  for (const name of readdirSync(root)) await build(join(root, name, 'brand.json'), temp())
})

test('the sample builds whole, with no placeholder left', async () => {
  const made = await build(new URL('../examples/acme/brand.json', import.meta.url).pathname, temp())
  for (const file of ['.claude-plugin/plugin.json', 'hooks/register.tsx', 'hooks/look.ts', 'types/index.d.ts', 'README.md', 'themes/acme.json', 'themes/acme-light.json'])
    assert.doesNotMatch(readFileSync(join(made.folder, file), 'utf8'), /__[A-Z]+__/, file)
  assert.equal(JSON.parse(readFileSync(join(made.folder, '.claude-plugin/plugin.json'))).name, 'acme-look')
})

test('a name with quotes and markup stays text', async () => {
  const made = await build(brandFile({ name: 'A"<b>', slug: 'ab', primary: '#112233' }), temp())
  assert.doesNotMatch(readFileSync(made.page, 'utf8'), /A"<b>/)
  JSON.parse(readFileSync(join(made.folder, '.claude-plugin/plugin.json')))
})

test('the command runs from a folder reached through a link', () => {
  const root = new URL('..', import.meta.url).pathname
  const link = join(temp(), 'link')
  symlinkSync(root, link)
  const said = execFileSync(process.execPath, [join(link, 'skills/company-branding/scripts/build.mjs'), join(root, 'examples/acme/brand.json'), '--out', temp()], { encoding: 'utf8' })
  assert.match(said, /acme-look/)
})

test('your messages in the apps can be read, and stand out from a light page, for any brand colour', () => {
  for (const primary of ['#000000', '#FFFFFF', '#FFFF00', '#00FF00', '#0000FF', '#808080', '#C2410C', '#002883'])
    for (const mode of ['dark', 'light']) {
      const c = messageInputs({ name: 'x', primary }, mode, terminalTheme({ name: 'x', primary }, mode).overrides)
      assert.ok(contrast(c['bg-user-message'], c['text-user-message']) >= 4.5, `${primary} ${mode}`)
      if (mode === 'light') assert.ok(contrast(c['bg-user-message'], '#FFFFFF') >= 1.25, `${primary} can't be seen on the page`)
    }
  assert.equal(messageInputs({ name: 'x', primary: '#002883' }, 'light', terminalTheme({ name: 'x', primary: '#002883' }, 'light').overrides)['bg-user-message'], '#002883')
})

test('a mark loses its own colours, and one the apps would refuse is refused here', () => {
  const mark = readMark('<svg viewBox="0 0 10 10"><title>Mark</title><path d="M0 0H9" fill="#FF0000"/><path d="M1 1" fill="none" stroke="red"/></svg>')
  assert.equal(mark.body, '<path d="M0 0H9" fill="currentColor"/><path d="M1 1" fill="none" stroke="currentColor"/>')
  assert.equal(readMark('<svg viewBox="0 0 9 9" fill="none" stroke="#FFF" stroke-width="2"><path d="M0 0"/></svg>').paint, 'fill="none" stroke="currentColor" stroke-width="2"')
  assert.throws(() => readMark('<svg viewBox="0 0 10 10"><image href="x.png"/></svg>'), /plain shapes/)
  assert.throws(() => readMark('<svg><path d="M0 0"/></svg>'), /viewBox/)
})

test('the command answers in JSON for an agent, and a bad file exits 1', () => {
  const script = new URL('../skills/company-branding/scripts/build.mjs', import.meta.url).pathname
  assert.equal(JSON.parse(execFileSync(process.execPath, [script, brandFile({ name: 'A', primary: '#112233' }), '--check', '--json'], { encoding: 'utf8' })).ok, true)
  try {
    execFileSync(process.execPath, [script, brandFile({ name: 'A' }), '--check', '--json'], { encoding: 'utf8' })
    assert.fail('it should exit 1')
  } catch (error) {
    assert.equal(error.status, 1)
    assert.deepEqual(JSON.parse(error.stdout).problems.map(p => p.field), ['primary'])
  }
})

test("only the person's own copy of the colour helper is ever run", () => {
  const root = temp()
  assert.equal(findHelper([root]), undefined)
  const folder = join(root, `claude-${process.getuid()}`, 'bundled-skills', '1', 'a', 'plugin-authoring')
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  writeFileSync(join(folder, 'make-colors.js'), '', { mode: 0o644 })
  assert.equal(findHelper([root]), join(folder, 'make-colors.js'))
  chmodSync(join(root, `claude-${process.getuid()}`), 0o777)
  assert.equal(findHelper([root]), undefined)
})

test('parts, mark place and movement reach the plugin', async () => {
  const made = await build(brandFile({ name: 'A', primary: '#112233', parts: { statusLine: false }, statusLine: ['cost'] }), temp())
  assert.deepEqual([made.has.statusLine, made.has.cost, made.has.logo], [false, false, true])
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(made.folder, '.claude-plugin/plugin.json'))).userConfig), ['logo', 'messages'])
  const scene = background => sceneOf({ primary: '#FFF3A3', strength: 'bold', logo: { mark: readMark('<svg viewBox="0 0 1 1"><path d="M0 0H1"/></svg>') }, background: { position: 'center', size: 50, animation: 'none', ...background } })
  assert.match(scene({ position: 'top-right' }), /xMaxYMin/)
  assert.match(scene({ opacity: 25 }), /opacity:0\.25/)
  assert.doesNotMatch(scene({}), /@keyframes|FFF3A3/)
  assert.match(scene({ animation: 'drift' }), /@keyframes.*prefers-reduced-motion/)
})

test('a look set up in a repository keeps its settings and its tests clean', async () => {
  const root = temp()
  execFileSync('git', ['init', '-q', root])
  mkdirSync(join(root, '.claude'))
  const settings = join(root, '.claude/settings.json')
  writeFileSync(settings, '{"model":"opus"}')
  const brand = brandFile({ name: 'Acme', primary: '#C2410C' })

  const made = await setUp(brand, root)
  assert.deepEqual(readdirSync(join(root, '.claude/skills')), ['acme-look'])
  assert.ok(!readdirSync(made.folder).includes('tests'))
  assert.equal(readFileSync(settings, 'utf8'), '{"model":"opus"}')
  assert.deepEqual(made.ignored, [])
  assert.match(readFileSync(join(made.folder, 'README.md'), 'utf8'), /nothing to install/)

  await setUp(brand, root, undefined, 'light')
  assert.deepEqual(JSON.parse(readFileSync(settings)), { model: 'opus', theme: 'custom:acme-look:acme-light' })

  writeFileSync(join(root, '.gitignore'), '.claude/\n')
  mkdirSync(join(root, '.claude/branding'))
  const inside = join(root, '.claude/branding/brand.json')
  writeFileSync(inside, readFileSync(brand))
  assert.equal((await setUp(inside, root)).ignored.length, 3)
  // The fix SKILL.md gives.
  writeFileSync(join(root, '.gitignore'), '.claude/*\n!.claude/branding/\n!.claude/skills/\n.claude/skills/*\n!.claude/skills/acme-look/\n')
  assert.deepEqual((await setUp(inside, root)).ignored, [])
})

test("setting up never writes over someone else's theme, broken settings or folder", async () => {
  const brand = brandFile({ name: 'Acme', primary: '#C2410C' })
  for (const [text, says] of [['{"theme":"dark"}', /already sets the theme "dark"/], ['{oops', /not valid JSON/]]) {
    const root = temp()
    mkdirSync(join(root, '.claude'))
    writeFileSync(join(root, '.claude/settings.json'), text)
    await assert.rejects(setUp(brand, root, undefined, 'dark'), says)
    assert.deepEqual(readdirSync(join(root, '.claude')), ['settings.json'])
  }
  const root = temp()
  mkdirSync(join(root, '.claude/skills/acme-look'), { recursive: true })
  await assert.rejects(setUp(brand, root), /there already/)
})
