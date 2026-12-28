import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { contrast, readable } from '../skills/company-branding/scripts/color.mjs'
import { build, readBrand } from '../skills/company-branding/scripts/build.mjs'
import { readMark } from '../skills/company-branding/scripts/backdrop.mjs'
import { GROUND, messageInputs, terminalTheme } from '../skills/company-branding/scripts/palette.mjs'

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
    for (const mode of ['dark', 'light']) {
      const { overrides: c } = terminalTheme({ name: 'x', primary }, mode)
      for (const key of TEXT) for (const ground of [GROUND[mode], c.userMessageBackground, c.bashMessageBackgroundColor])
        assert.ok(contrast(c[key], ground) >= 4.5, `${primary} ${mode} ${key} on ${ground}`)
    }
})

test('a wrong brand file says which field to fix', () => {
  assert.throws(() => readBrand(brandFile({ primary: '#112233' })), /^Error: name:/)
  assert.throws(() => readBrand(brandFile({ name: 'A', primary: 'red' })), /primary: "red"/)
  assert.throws(() => readBrand(brandFile({ name: 'A', primary: '#112233', words: { think: ['x'] } })), /words.think/)
  assert.throws(() => readBrand(brandFile({ name: 'A', primary: '#112233', slug: '../up' })), /slug/)
  assert.throws(() => readBrand(brandFile({ name: 'A', primary: '#112233', logo: { onDark: 'no.png' } })), /logo.onDark/)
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
    }
  assert.equal(messageInputs({ name: 'x', primary: '#002883' }, 'light', terminalTheme({ name: 'x', primary: '#002883' }, 'light').overrides)['bg-user-message'], '#002883')
})

test('a mark loses its own colours, and one the apps would refuse is refused here', () => {
  const mark = readMark('<svg viewBox="0 0 10 10"><title>Mark</title><path d="M0 0H9" fill="#FF0000"/><path d="M1 1" fill="none" stroke="red"/></svg>')
  assert.equal(mark.body, '<path d="M0 0H9" fill="currentColor"/><path d="M1 1" fill="none" stroke="currentColor"/>')
  assert.throws(() => readMark('<svg viewBox="0 0 10 10"><image href="x.png"/></svg>'), /logo.mark/)
  assert.throws(() => readMark('<svg><path d="M0 0"/></svg>'), /viewBox/)
})
