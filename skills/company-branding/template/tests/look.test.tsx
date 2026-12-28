import { expect, mock, test } from 'claude-code/testing'

import { APP_COLORS, BRAND, SCENE } from '../hooks/brand'
import { answersIn, isAnswer, partsFor, sceneFor, themesFor, toneOf, wordFor } from '../hooks/look'

const engine = (on: any, words = 'ENGINE') => on('ui.render', () => ({ type: 'Text', props: {}, children: [words] }))
const at = (component: string, props: object) => ({ plugin: '__PLUGIN__', component, requestId: 'one', surface: 'terminal', props }) as any

test('the logo follows the theme, and letters stand in where the background is unknown', () => {
  expect(toneOf(undefined)).toBe('dark')
  expect(toneOf('custom:__PLUGIN__:__SLUG__')).toBe('dark')
  expect(toneOf('custom:__PLUGIN__:__SLUG__-light')).toBe('light')
  expect(toneOf('light-daltonized')).toBe('light')
  expect(toneOf('auto')).toBe(null)
  expect(toneOf('custom:other:thing')).toBe(null)
})

test('a resumed chat finds the answers and leaves out notes between steps', () => {
  const found = answersIn([
    { role: 'user', text: 'Go' },
    { role: 'assistant', text: 'Checking the logs.\nThen the tests.' },
    { role: 'user', text: '', toolResults: [{}] },
    { role: 'assistant', text: 'Yes.' },
  ])
  expect(found).toEqual(['Yes.'])
  expect(isAnswer('Yes.', found)).toBe(true)
  expect(isAnswer('Checking the logs.\nThen the tests.', found)).toBe(false)
})

test('a word holds still, and an unnamed phase keeps its own', () => {
  expect(wordFor('nothing', 'Sauteing')).toBe('Sauteing')
  expect(wordFor('thinking', 'Sauteing')).toBe(wordFor('thinking', 'Sauteing'))
})

for (const [name, text, isBoxed] of [['an answer', 'Yes, it is deployed.', true], ['a note', 'Looking.\nStill looking.', false]] as const)
  test(`${name} ${isBoxed ? 'gets' : 'gets no'} block`, async ($, on) => {
    engine(on)
    on('session.cwd', () => ({ value: '/work/shop' }))
    on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '' } }) as any)
    on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
    await $.turn.complete({ answer: 'Yes, it is deployed.', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't' })
    const ui = await $.ui.mount(at('AssistantMessage', { text, isFirstOfReply: true }))
    const box = await ui.find({ type: 'Box' })
    expect(box?.props.backgroundColor).toBe(isBoxed && BRAND.has.messages ? 'bashMessageBackgroundColor' : undefined)
    expect(await ui.find({ type: 'Text', text: /ENGINE/ })).toBeDefined()
    await ui.unmount()
  })

for (const [name, extra, isBoxed] of [['your message', {}, true], ['a task notice', { task: {} }, false]] as const)
  test(`${name} ${isBoxed ? 'gets' : 'gets no'} block`, async ($, on) => {
    engine(on)
    const ui = await $.ui.mount(at('UserMessage', { text: 'Hi', origin: { kind: 'composer' }, isExpanded: false, ...extra }))
    expect((await ui.find({ type: 'Box' }))?.props.backgroundColor).toBe(isBoxed && BRAND.has.messages ? 'userMessageBackground' : undefined)
    await ui.unmount()
  })

for (const [name, term, isReadable] of [['a terminal with pictures', 'ghostty', true], ['a plain terminal', 'Apple_Terminal', true], ['a missing file', 'ghostty', false]] as const)
  test(`start screen: ${name}, with Claude's logo kept`, async ($, on) => {
    mock.env(on, { TERM_PROGRAM: term })
    on('settings.read', () => ({ value: { theme: 'dark' } }) as any)
    on('fs.read', () => { if (!isReadable) throw new Error('gone'); return { value: { base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' } } as any })
    engine(on, 'CLAUDE LOGO')
    const ui = await $.ui.mount({ ...at('Welcome', { version: '1', model: 'm', plan: 'p', cwd: '/', agent: null, isLive: true }), requestId: 'site:welcome' })
    const hasPicture = BRAND.has.logo && BRAND.logo.dark && term === 'ghostty' && isReadable
    expect((await ui.find({ type: 'Image' })) !== undefined).toBe(hasPicture)
    expect(await ui.find({ type: 'Text', text: /CLAUDE LOGO/ })).toBeDefined()
    await ui.unmount()
  })

test('the status line shows the figures, and gives way to your own', async ($, on) => {
  engine(on, 'THEIRS')
  on('session.cwd', () => ({ value: '/work/shop' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '' } }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  await $.turn.complete({ answer: 'Done.', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't' })
  await $.session.measure({ context: { window: 200000, percent: 64 }, rateLimits: [], cost: { usd: 1.2 }, changed: ['context', 'cost'] })
  const props = { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 80 }
  const ui = await $.ui.mount(at('StatusLine', props))
  const shows = (part: 'folder' | 'context' | 'cost') => BRAND.has.statusLine && BRAND.statusLine.includes(part)
  expect((await ui.find({ type: 'Text', text: /^shop$/ })) !== undefined).toBe(shows('folder'))
  expect((await ui.find({ type: 'Text', text: /64% context/ }))?.props.color).toBe(shows('context') ? 'warning' : undefined)
  expect((await ui.find({ type: 'Text', text: /1\.20/ })) !== undefined).toBe(shows('cost'))
  await ui.unmount()
  const theirs = await $.ui.mount(at('StatusLine', { ...props, text: 'mine' }))
  expect(await theirs.find({ type: 'Text', text: /THEIRS/ })).toBeDefined()
  await theirs.unmount()
})

test('the apps take the colours, and a refusal never stops a session', async ($, on) => {
  let sets = 0
  on('theme.set', () => { sets += 1; throw new Error('older app') })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(sets).toBe(APP_COLORS ? themesFor(APP_COLORS, BRAND.has).length : 0)
})

for (const plugin of ['__PLUGIN__', 'another'])
  test(`the mark is drawn behind the chat for ${plugin}'s theme: ${plugin === '__PLUGIN__'}`, async ($, on) => {
    engine(on)
    const ui = await $.ui.mount({ ...at('Backdrop', { scene: 'mark', plugin, glass: false }), surface: 'desktop' })
    expect((await ui.find({ type: 'Svg' })) !== undefined).toBe(plugin === '__PLUGIN__' && SCENE !== null)
    await ui.unmount()
  })

for (const [word, isOurs] of [['Working', true], ['Creating notes.md', false]] as const)
  test(`on the desktop app, "${word}" ${isOurs ? 'becomes our word' : 'stays'}`, async ($, on) => {
    on('ui.render', (_: any, e: any) => ({ type: 'Text', props: {}, children: [e.props.word] }))
    const ui = await $.ui.mount({ ...at('Spinner', { word, message: null, suffix: '…', mode: 'thinking' }), surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: isOurs && BRAND.has.words ? wordFor('working', word) : word })).toBeDefined()
    await ui.unmount()
  })

test('a person can switch a part off, and never on', () => {
  const off = partsFor(Object.fromEntries(Object.keys(BRAND.has).map(part => [part, false])))
  expect(Object.values(off).some(Boolean)).toBe(false)
  expect(partsFor({})).toEqual(BRAND.has)
  expect(partsFor(Object.fromEntries(Object.keys(BRAND.has).map(part => [part, true])))).toEqual(BRAND.has)
  expect(sceneFor(off)).toBe(null)
  if (SCENE) expect(sceneFor({ ...BRAND.has, animation: false })?.includes('@keyframes')).toBe(false)
  if (APP_COLORS) {
    const plain = themesFor(APP_COLORS, off)
    expect(plain.length).toBe(1)
    expect(JSON.stringify(plain).includes('-user-message')).toBe(false)
  }
})
