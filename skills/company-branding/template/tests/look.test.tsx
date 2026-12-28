import { expect, mock, test } from 'claude-code/testing'

import { APP_COLORS, BRAND, SCENE } from '../hooks/brand'
import { answersIn, partsFor, sceneFor, themesFor, toneOf, wordFor } from '../hooks/look'

const engine = (on: any, words = 'ENGINE') => on('ui.render', () => ({ type: 'Text', props: {}, children: [words] }))
const at = (component: string, props: object) => ({ plugin: '__PLUGIN__', component, requestId: 'one', surface: 'terminal', props }) as any

test('the logo follows the theme, and letters stand in where the background is unknown', () => {
  expect(toneOf(undefined)).toBe('dark')
  expect(toneOf(`custom:${BRAND.slug}-look:${BRAND.slug}`)).toBe('dark')
  expect(toneOf(`custom:${BRAND.slug}-look:${BRAND.slug}-light`)).toBe('light')
  expect(toneOf('light-daltonized')).toBe('light')
  expect(toneOf('dark-ansi')).toBe('dark')
  expect(toneOf('light-ansi')).toBe('light')
  expect(toneOf(`custom:${BRAND.slug}-look:unknown`)).toBe(null)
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
})

test('the spinner uses a company word when one was given for this phase', async ($, on) => {
  const word = 'Sauteing'
  const choices = BRAND.words.thinking
  let shown = ''
  on('ui.render', (_: any, e: any) => {
    shown = e.props.word
    return { type: 'Text', props: {}, children: ['ENGINE'] }
  })
  const ui = await $.ui.mount(at('Spinner', { word, message: null, suffix: '…', mode: 'thinking' }))
  expect(choices ? choices.includes(shown) : shown === word).toBe(true)
  expect(wordFor('nothing', word)).toBe(word)
  for (const [phase, words] of Object.entries(BRAND.words)) expect(wordFor(phase, '')).toBe(words![0])
  await ui.unmount()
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
    const hasPicture = BRAND.has.logo && !!BRAND.logo.dark && term === 'ghostty' && isReadable
    const image = await ui.find({ type: 'Image' })
    expect(!!image).toBe(hasPicture)
    if (hasPicture) {
      expect(image?.props.columns).toBe(BRAND.logo.dark?.columns)
      expect(image?.props.rows).toBe(BRAND.logo.dark?.rows)
    }
    expect(await ui.find({ type: 'Text', text: /CLAUDE LOGO/ })).toBeDefined()
    await ui.unmount()
  })

test('the status line shows the figures, and gives way to your own', async ($, on) => {
  engine(on, 'THEIRS')
  let runs = 0
  on('session.cwd', () => ({ value: '/work/shop' }))
  on('process.run', () => { runs++; return { value: { exitCode: 0, stdout: 'main\n', stderr: '' } } as any })
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  await $.turn.complete({ answer: 'Done.', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't' })
  await $.session.measure({ context: { window: 200000, percent: 64 }, rateLimits: [], cost: { usd: 1.2 }, changed: ['context', 'cost'] })
  const props = { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 80 }
  const ui = await $.ui.mount(at('StatusLine', props))
  const shows = (part: 'folder' | 'branch' | 'context' | 'cost') => BRAND.has.statusLine && BRAND.statusLine.includes(part)
  expect(runs).toBe(shows('branch') ? 1 : 0)
  expect((await ui.find({ type: 'Text', text: /^main$/ })) !== undefined).toBe(shows('branch'))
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
    expect(plain[0]!.colors?.inputs.light?.['bg-user-message']).toBe(undefined)
  }
})

test('the first answer keeps its block, but a summary or shared ending gets none', async ($, on) => {
  engine(on)
  on('session.cwd', () => ({ value: '/work/shop' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '' } }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  const ending = 'a'.repeat(200)
  for (let i = 0; i <= 200; i++)
    await $.turn.complete({ answer: i + ending, reason: 'answer', durationMs: 1, isAborted: false, turnId: String(i) })
  for (const [id, text, boxed] of [['first', '0' + ending, BRAND.has.messages], ['summary', '200' + ending, false], ['note', 'other' + ending, false]] as const) {
    const ui = await $.ui.mount({ ...at('AssistantMessage', { text, isFirstOfReply: true, ...(id === 'summary' && { isSummary: true }) }), requestId: id })
    expect(!!(await ui.find({ type: 'Box' }))).toBe(boxed)
    await ui.unmount()
  }
})

test('disabled messages and status need no history, figures or git', {
  options: { ...(BRAND.has.messages && { messages: false }), ...(BRAND.has.statusLine && { statusLine: false }) },
}, async ($, on) => {
  let calls = 0
  on('state.set', { plugin: '__PLUGIN__' }, (_, e, next) => { calls++; return next(e) })
  on('session.messages', () => { calls++; return { value: [] } as any })
  on('session.usage', () => { calls++; throw new Error('off') })
  on('session.cwd', () => { calls++; return { value: '/' } })
  on('process.run', () => { calls++; throw new Error('off') })
  on('theme.set', () => { throw new Error('older app') })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.complete({ answer: 'Done.', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't' })
  await $.session.measure({ context: { window: 200000, percent: 64 }, rateLimits: [], changed: ['context'] })
  expect(calls).toBe(0)
})
