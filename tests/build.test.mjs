import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'

import { contrast, readable } from '../skills/company-branding/scripts/color.mjs'
import { SCHEMA } from '../skills/company-branding/scripts/brand.mjs'
import { build, findHelper, readBrand, setUp } from '../skills/company-branding/scripts/build.mjs'
import { readMark, sceneOf } from '../skills/company-branding/scripts/backdrop.mjs'
import { CONTRAST, GROUND, appDefinition, messageInputs, terminalTheme } from '../skills/company-branding/scripts/palette.mjs'

const temp = () => mkdtempSync(join(tmpdir(), 'branding-'))
const brandFile = brand => { const path = join(temp(), 'brand.json'); writeFileSync(path, JSON.stringify(brand)); return path }

test('contrast matches the WCAG ends', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.equal(readable('#FFFFFF', ['#000000', '#FFFFFF'], '#FFFFFF'), null)
})

const TEXT = ['text', 'claude', 'inactive', 'subtle', 'success', 'warning', 'error', 'permission', 'planMode']
test('any brand colour gives text that reads on every block, in both modes', () => {
  for (const primary of ['#000000', '#FFFFFF', '#FFFF00', '#00FF00', '#0000FF', '#FF00FF', '#808080', '#C2410C', '#002883'])
    for (const strength of ['subtle', 'balanced', 'bold']) for (const [level, floor] of Object.entries(CONTRAST))
      for (const mode of ['dark', 'light']) {
        const { overrides: c } = terminalTheme({ name: 'x', primary, strength, contrast: level }, mode)
        for (const key of TEXT) for (const ground of [GROUND[mode], c.userMessageBackground, c.userMessageBackgroundHover, c.bashMessageBackgroundColor])
          assert.ok(contrast(c[key], ground) >= floor, `${primary} ${strength} ${level} ${mode} ${key} on ${ground}`)
      }
})

test('plan mode does not look like normal mode', () => {
  for (const mode of ['dark', 'light']) {
    const { overrides: c } = terminalTheme({ name: 'x', primary: '#002883' }, mode)
    assert.notEqual(c.planMode, c.promptBorder)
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
  const root = fileURLToPath(new URL('../examples/', import.meta.url))
  for (const name of readdirSync(root)) await build(join(root, name, 'brand.json'), temp())
})

test('the sample builds whole, with no placeholder left', async () => {
  const made = await build(fileURLToPath(new URL('../examples/acme/brand.json', import.meta.url)), temp())
  for (const file of ['.claude-plugin/plugin.json', 'hooks/register.tsx', 'hooks/look.ts', 'types/index.d.ts', 'README.md', 'themes/acme.json', 'themes/acme-light.json'])
    assert.doesNotMatch(readFileSync(join(made.folder, file), 'utf8'), /__[A-Z]+__/, file)
  for (const [name, mode] of [['acme', 'dark'], ['acme-light', 'light']])
    assert.equal(JSON.parse(readFileSync(join(made.folder, `themes/${name}.json`))).base, mode)
  assert.equal(JSON.parse(readFileSync(join(made.folder, '.claude-plugin/plugin.json'))).name, 'acme-look')
})

test('a name with quotes and markup stays text', async () => {
  const made = await build(brandFile({ name: 'A"<b>', slug: 'ab', primary: '#112233' }), temp())
  assert.doesNotMatch(readFileSync(made.page, 'utf8'), /A"<b>/)
  JSON.parse(readFileSync(join(made.folder, '.claude-plugin/plugin.json')))
})

test('the command runs from a folder reached through a link', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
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
  if (!process.getuid) return
  const folder = join(root, `claude-${process.getuid()}`, 'bundled-skills', '1', 'a', 'plugin-authoring')
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  writeFileSync(join(folder, 'make-colors.js'), '', { mode: 0o644 })
  assert.equal(findHelper([root]), join(folder, 'make-colors.js'))
  chmodSync(folder, 0o777)
  assert.equal(findHelper([root]), undefined)
  chmodSync(folder, 0o700)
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

  writeFileSync(join(root, '.gitignore'), '.claude/\n')
  mkdirSync(join(root, '.claude/branding'))
  const inside = join(root, '.claude/branding/brand.json')
  writeFileSync(inside, readFileSync(brand))
  assert.ok((await setUp(inside, root)).ignored.includes('.claude/branding/brand.json'))
  // The fix SKILL.md gives.
  writeFileSync(join(root, '.gitignore'), '.claude/*\n!.claude/branding/\n!.claude/skills/\n.claude/skills/*\n!.claude/skills/acme-look/\n')
  assert.deepEqual((await setUp(inside, root)).ignored, [])
})

const script = fileURLToPath(new URL('../skills/company-branding/scripts/build.mjs', import.meta.url))
const acme = fileURLToPath(new URL('../examples/acme/brand.json', import.meta.url))
const plain = { name: 'Plain', primary: '#123456' }
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 5000 })
const moduleOf = made => import(pathToFileURL(join(made.folder, 'hooks/brand.ts')))

test('git checks the whole look and its inputs, then a teammate can build from just the shared files', async () => {
  const root = temp(), copy = temp()
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
  for (const dir of [root, copy]) git(dir, 'init', '-q')
  const name = 'café team.json'
  const logo = { onDark: 'dark logo.png', onLight: 'lumière.png', mark: 'my mark.svg' }
  for (const file of Object.values(logo)) copyFileSync(join(dirname(acme), file.endsWith('svg') ? 'mark.svg' : 'logo-on-light.png'), join(root, file))
  writeFileSync(join(root, name), JSON.stringify({ ...plain, logo }))
  const ignore = join(root, '.gitignore')
  writeFileSync(ignore, '*.png\n*.svg\ncafé team.json\nregister.tsx\nthemes/\n.company-branding.json\n')
  const result = await setUp(join(root, name), root)
  const prefix = '.claude/skills/plain-look/'
  assert.deepEqual(result.ignored.sort(), [name, ...Object.values(logo), ...['assets/logo-on-dark.png', 'assets/logo-on-light.png', 'themes/plain.json', 'themes/plain-light.json', 'hooks/register.tsx', '.company-branding.json'].map(f => prefix + f)].sort())
  writeFileSync(ignore, '')
  assert.deepEqual((await setUp(join(root, name), root)).ignored, [])
  for (const file of git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(copy, file)), { recursive: true })
    copyFileSync(join(root, file), join(copy, file))
  }
  assert.deepEqual((await setUp(join(copy, name), copy)).ignored, [])
  assert.deepEqual(readFileSync(join(copy, prefix, 'assets/logo-on-light.png')), readFileSync(join(root, logo.onLight)))
  const failed = await setUp(join(root, name), temp())
  assert.ok(failed.gitError)
  assert.equal(failed.ignored, null)
})

for (const make of [build, setUp]) {
  test(`${make.name} refuses a borrowed name, keeps extra files and stops on edits or links`, async () => {
    const root = temp()
    const folder = join(root, make === build ? '' : '.claude/skills', 'acme-look')
    mkdirSync(join(folder, 'hooks'), { recursive: true })
    const code = join(folder, 'hooks/brand.ts')
    writeFileSync(code, '// Written by Company Branding from a guess')
    await assert.rejects(make(acme, root))
    renameSync(folder, join(root, 'other'))
    await make(acme, root)
    const extra = join(folder, 'assets/mine.png')
    const logo = join(folder, 'assets/logo-on-light.png')
    const readme = join(folder, 'README.md')
    writeFileSync(extra, 'mine')
    const next = brandFile({ ...plain, slug: 'acme' })
    await make(next, root)
    assert.equal(readFileSync(extra, 'utf8'), 'mine')
    assert.equal(existsSync(logo), false)
    const before = readFileSync(code)
    writeFileSync(readme, 'edited')
    await assert.rejects(make(acme, root))
    assert.equal(readFileSync(readme, 'utf8'), 'edited')
    unlinkSync(readme)
    const outside = brandFile(plain)
    symlinkSync(outside, readme)
    await assert.rejects(make(acme, root))
    assert.deepEqual(JSON.parse(readFileSync(outside)), plain)
    unlinkSync(readme)
    writeFileSync(logo, 'another picture')
    await assert.rejects(make(acme, root))
    assert.equal(readFileSync(logo, 'utf8'), 'another picture')
    assert.deepEqual(readFileSync(code), before)
  })
}

test('a failed rebuild leaves the plugin and its preview together', async () => {
  const root = temp()
  const { folder, page } = await build(acme, root)
  const theme = join(folder, 'themes/acme.json')
  const before = readFileSync(theme)
  const next = brandFile({ ...plain, slug: 'acme' })
  writeFileSync(page, 'my page')
  await assert.rejects(build(next, root))
  assert.equal(readFileSync(page, 'utf8'), 'my page')
  assert.deepEqual(readFileSync(theme), before)
  unlinkSync(page)
  symlinkSync(theme, page)
  await assert.rejects(build(next, root))
  assert.deepEqual(readFileSync(theme), before)
})

test('a linked skills folder must stay in the repository, and settings stay alone', async () => {
  const root = temp(), outside = temp()
  const link = join(root, '.claude/skills')
  mkdirSync(dirname(link))
  symlinkSync(outside, link)
  await assert.rejects(setUp(acme, root))
  assert.deepEqual(readdirSync(outside), [])
  unlinkSync(link)
  mkdirSync(join(root, 'shared'))
  symlinkSync('../shared', link)
  const settings = join(root, '.claude/settings.json')
  writeFileSync(settings, 'not json')
  execFileSync('git', ['init', '-q', root])
  writeFileSync(join(root, '.gitignore'), '.claude/skills\nshared/*/hooks/register.tsx\n')
  assert.deepEqual((await setUp(acme, root)).ignored.sort(), ['.claude/skills', 'shared/acme-look/hooks/register.tsx'])
  assert.ok(existsSync(join(root, 'shared/acme-look/README.md')))
  const skill = join(root, 'shared/acme-look')
  renameSync(skill, join(root, 'look'))
  symlinkSync('../look', skill)
  await setUp(acme, root)
  assert.ok(existsSync(join(root, 'look/README.md')))
  assert.equal(readFileSync(settings, 'utf8'), 'not json')
  const result = run(acme, '--repo', root, '--theme', 'dark')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /--theme.*removed/)
})

test('a name stays data in the module, the guide and the preview', async () => {
  const name = 'A $& $1 "$" ![logo](link) <b>__NAME__'
  const made = await build(brandFile({ ...plain, name, slug: 'sample' }), temp())
  const data = await moduleOf(made)
  assert.equal(data.BRAND.name, name)
  assert.deepEqual(Object.keys(data).sort(), ['APP_COLORS', 'BRAND', 'SCENE', 'SOUND', 'STYLE'])
  for (const file of [made.page, join(made.folder, 'README.md')])
    assert.doesNotMatch(readFileSync(file, 'utf8'), /<b>__NAME__|!\[logo\]\(link\).*<b>/)
  assert.doesNotMatch(readFileSync(join(made.folder, 'README.md'), 'utf8'), /!\[logo\]\(link\)/)
  for (const c of ['\n', '\r', '\x1b', '\x85', '\u2028', '\u2029']) {
    const bad = problemsOf({ ...plain, name: 'A' + c + 'B', logo: { letters: [c] }, words: { thinking: ['word' + c] } })
    assert.equal(bad.length, 3)
  }
  const result = run(brandFile({ ...plain, ['bad\x1b[31m']: true }), '--check')
  assert.equal(result.status, 1)
  assert.doesNotMatch(result.stderr, /\x1b/)
  assert.match(result.stderr, /\\u001b/)
})

test('SVGs keep groups and transforms and refuse anything outside plain shapes', async () => {
  const path = brandFile({ ...plain, logo: { mark: 'mark.svg' } })
  const svg = body => writeFileSync(join(dirname(path), 'mark.svg'), `<svg viewBox='0 0 40 40'>${body}</svg>`)
  svg("<!-- a --><title>My mark</title><g transform='translate(2 1)' fill='red'><rect width='2' height='3'/></g>")
  const { brand, notes } = await build(path, temp())
  assert.match(brand.logo.mark.body, /transform="translate\(2 1\)" fill="currentColor"/)
  assert.ok(notes.some(note => note.includes('title')))
  for (const part of ['<path onclick ="x"/>', '<g style="fill:red"/>', '<a/>', '<script/>', '<path fill="url(#a)"/>', '<g><path/></svg>']) {
    svg(part)
    await assert.rejects(build(path, temp()), /logo.mark/)
  }
})

test('the command refuses bad PNG headers, empty pictures, large files and pipes', () => {
  const path = brandFile({ ...plain, logo: { onDark: 'logo.png' } })
  const file = join(dirname(path), 'logo.png')
  const png = readFileSync(join(dirname(acme), 'logo-on-dark.png'))
  for (const offset of [0, 8, 12, 16, 20]) {
    const bytes = Buffer.from(png)
    bytes.writeUInt32BE(0, offset)
    writeFileSync(file, bytes)
    assert.equal(run(path, '--check').status, 1)
  }
  writeFileSync(file, Buffer.alloc(200001))
  assert.match(run(path, '--check').stderr, /200 KB/)
  if (process.platform !== 'win32') {
    unlinkSync(file)
    execFileSync('mkfifo', [file])
    assert.match(run(path, '--check').stderr, /regular file/)
  }
})

test('checking and building agree on exact colours, minimum contrast and status notes', () => {
  const bad = brandFile({ ...plain, contrast: 'high', terminal: { dark: { text: '#999999', userBlock: '#000000', replyBlock: '#000000' } } })
  const good = brandFile({ ...plain, terminal: { light: { text: '#555555' } } })
  for (const args of [['--check'], ['--out', temp()]]) {
    assert.match(run(bad, ...args).stderr, /terminal.dark.text.*lighter/)
    const result = JSON.parse(run(good, ...args, '--json').stdout)
    assert.ok(result.lowest.light >= 4.5 && result.lowest.dark >= 4.5)
    for (const [primary, status] of [['#B91C1C', 'error'], ['#15803D', 'success'], ['#B91C20', 'error']]) {
      const made = JSON.parse(run(brandFile({ ...plain, primary }), ...args, '--json').stdout)
      assert.ok(made.ok && made.notes.some(n => n.includes('light accent') && n.includes(status)))
    }
  }
})

test('the preview uses both terminal boxes and the desktop colours that won', async () => {
  const png = readFileSync(join(dirname(acme), 'logo-on-dark.png'))
  const file = brandFile({ ...plain, name: 'Daylight', logo: { onDark: 'wide.png', onLight: 'tall.png' } })
  for (const [name, w, h] of [['wide', 400, 20], ['tall', 20, 400]]) {
    png.writeUInt32BE(w, 16)
    png.writeUInt32BE(h, 20)
    writeFileSync(join(dirname(file), name + '.png'), png)
  }
  const helper = join(temp(), 'helper.mjs')
  writeFileSync(helper, `export function makeColors({dark}) {
    const best = dark.gray.anchors['surface-1'] !== '${appDefinition(plain).dark.gray.anchors['surface-1']}'
    return { problems: best ? [] : ['try again'], theme: { inputs: { dark: { 'gray-850': best ? '#123123' : '#456456' } } } }
  }`)
  const made = await build(file, temp(), helper)
  const html = readFileSync(made.page, 'utf8')
  const { BRAND, APP_COLORS } = await moduleOf(made)
  assert.deepEqual(BRAND.logo, { dark: { columns: 48, rows: 1 }, light: { columns: 2, rows: 12 } })
  for (const { columns, rows } of Object.values(BRAND.logo))
    assert.ok(html.includes(`width:${columns * 8}px;height:${rows * 16}px;max-width:100%`))
  assert.ok(made.notes.some(n => n.includes('onLight')))
  assert.equal(APP_COLORS.inputs.dark['gray-850'], '#123123')
  assert.match(html, /class="app" style="background:#123123/)
})

test('disabled company words and logo letters stay out of the look', async () => {
  const made = await build(brandFile({
    ...plain, parts: { words: false, logo: false, statusLine: false, background: false },
    logo: { letters: ['hidden logo'], onDark: 'gone.png', mark: 'gone.svg' }, words: { thinking: ['hidden word'] },
  }), temp())
  const { BRAND } = await moduleOf(made)
  assert.deepEqual([BRAND.statusLine, BRAND.words, BRAND.letters], [[], {}, []])
  assert.doesNotMatch(readFileSync(made.page, 'utf8'), /hidden (logo|word)/)
})

test('Windows device names cannot become theme files', () => {
  for (const slug of ['con', 'prn', 'aux', 'nul', 'com1', 'lpt9']) {
    assert.match(problemsOf({ ...plain, slug })[0], /Windows/)
    assert.match(problemsOf({ ...plain, name: slug.toUpperCase() })[0], /Windows/)
  }
})

test('marks from common icon sets work, without their page details', () => {
  for (const root of ['class="lucide lucide-x" stroke-width="2"', 'role="img" preserveAspectRatio="xMidYMid meet"', 'aria-hidden="true" data-slot="icon" focusable="false"']) {
    const notes = []
    const { body } = readMark(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${root}><path class="a" d="M1 1h9v9z"/></svg>`, notes)
    assert.equal(body, '<path d="M1 1h9v9z"/>')
    assert.equal(notes.length, 1)
  }
})

test('links someone added to a look are still links after a rebuild', async () => {
  const brand = brandFile({ name: 'Plain', primary: '#223344' }), out = temp()
  const { folder } = await build(brand, out)
  mkdirSync(join(folder, 'notes'))
  writeFileSync(join(folder, 'notes/a.md'), 'mine')
  symlinkSync('notes', join(folder, 'linked'))
  symlinkSync('a.md', join(folder, 'notes/b.md'))
  await build(brand, out)
  assert.equal(readlinkSync(join(folder, 'linked')), 'notes')
  assert.equal(readlinkSync(join(folder, 'notes/b.md')), 'a.md')
  assert.equal(readFileSync(join(folder, 'linked/b.md'), 'utf8'), 'mine')
})
