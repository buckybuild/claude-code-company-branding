import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Figures } from '../types'
import { APP_COLORS, BRAND } from './brand'
import { answersIn, keyOf, partsFor, sceneFor, themesFor, toneOf, wordFor } from './look'

const answers = atom({ plugin: '__PLUGIN__', key: 'answers' } as const, [], { shape: 'answers-2' })
const figures = atom({ plugin: '__PLUGIN__', key: 'figures' } as const, { folder: '', branch: '', percent: null, usd: null }, { shape: 'figures-1' })

async function readPlace($: EngineInterface): Promise<Pick<Figures, 'folder' | 'branch'>> {
  const cwd = await $.session.cwd()
  const folder = cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? cwd
  if (!BRAND.statusLine.includes('branch')) return { folder, branch: '' }
  try {
    const { exitCode, stdout } = await $.process.run(['git', '--no-optional-locks', 'branch', '--show-current'], { cwd, timeoutMs: 2000 })
    const branch = exitCode === 0 ? stdout.trim() : ''
    return { folder, branch: branch === 'gitbutler/workspace' ? 'GitButler' : branch }
  } catch {
    return { folder, branch: '' }
  }
}

export const register: Register = (on, options) => {
  // What the company built in, less what this person switched off.
  const has = partsFor(options)
  const place = has.statusLine && (BRAND.statusLine.includes('folder') || BRAND.statusLine.includes('branch'))
  const context = has.statusLine && BRAND.statusLine.includes('context')
  const usage = context || (has.statusLine && has.cost)
  const scene = sceneFor(has)
  const pictures: { dark?: string; light?: string } = {}

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    // An older app refuses a theme with a part it doesn't know, so each try asks for less.
    for (const theme of APP_COLORS ? themesFor(APP_COLORS, has) : []) {
      try {
        await $.theme.set(theme)
        break
      } catch {
        // The next one is plainer. After the last, the app keeps its own look.
      }
    }
    if (has.messages) {
      try {
        const past = await Promise.all(answersIn(await $.session.messages()).map(keyOf))
        if (past.length) await update($, answers, list => [...new Set([...list, ...past])])
      } catch {
        // New answers still get their blocks.
      }
    }
    if (place || usage) {
      try {
        const here = place ? await readPlace($) : { folder: '', branch: '' }
        const used = usage ? await $.session.usage() : null
        await update($, figures, () => ({ ...here, percent: context ? used?.context.percent ?? null : null, usd: has.cost ? used?.cost?.usd ?? null : null }))
      } catch {
        // The figures fill in from the next turn.
      }
    }
    return started
  })

  if (usage) on('session.measure', async ($, e, next) => {
    await update($, figures, f => ({ ...f, percent: context ? e.context.percent ?? f.percent : null, usd: has.cost ? e.cost?.usd ?? f.usd : null }))
    return next(e)
  })

  if (has.messages || place) on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (has.messages && e.reason === 'answer' && e.answer.trim()) {
        const key = await keyOf(e.answer)
        await update($, answers, list => list.includes(key) ? list : [...list, key])
      }
      if (place) {
        const here = await readPlace($)
        await update($, figures, f => ({ ...f, ...here }))
      }
    }
    return next(e)
  })

  // The logo stands apart, above Claude's own.
  if (has.logo) on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    const claude = await next(e)
    if (e.surface !== 'terminal' || !claude) return claude
    const { Box, Text, Image } = $.ui.resolve(e)
    const tone = toneOf(await $.settings.read({ key: 'theme' }))
    const canDraw = /^(ghostty|kitty)$/i.test((await $.env.get('TERM_PROGRAM')) ?? '')
    if (canDraw && tone && BRAND.logo[tone] && pictures[tone] === undefined) {
      try {
        pictures[tone] = (await $.fs.read(`${$.plugin.root}/assets/logo-on-${tone}.png`, { as: 'bytes' })).base64
      } catch {
        // The letters below stand in.
      }
    }
    const size = tone && BRAND.logo[tone]
    const picture = canDraw && tone ? pictures[tone] : undefined
    const letters = BRAND.letters.length > 0 ? BRAND.letters : [BRAND.name]
    return (
      <Box flexDirection="column">
        <Box flexDirection="column" marginTop={1} marginBottom={2} paddingLeft={1}>
          {picture && size ? <Image source={{ png: picture }} columns={size.columns} rows={size.rows} alt={BRAND.name} /> : letters.map(l => <Text key={l} bold>{l}</Text>)}
        </Box>
        {claude}
      </Box>
    )
  })

  // Theme colours, not hex, so blocks follow whichever theme is picked in /theme.
  // Claude Code leaves a blank line above each message, so blocks pad only the bottom.
  if (has.messages) on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const row = await next(e)
    // Task notices and other agents' messages keep their own look.
    if (e.surface !== 'terminal' || !row || e.props.task || e.props.from) return row
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column" backgroundColor="userMessageBackground" paddingX={1} paddingBottom={1} marginTop={1}>{row}</Box>
  })

  if (has.messages) on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal' || !row || e.props.isSummary || !e.props.text.trim()) return row
    if (!(await read($, answers)).includes(await keyOf(e.props.text))) return row
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column" backgroundColor="bashMessageBackgroundColor" paddingX={1} paddingBottom={1} marginTop={1}>{row}</Box>
  })

  if (scene) on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.props.plugin !== '__PLUGIN__' || (e.surface !== 'desktop' && e.surface !== 'mobile')) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={scene} alt="" isInteractive={has.animation} />
  })

  // The desktop app names the step it is on, such as "Creating notes.md". Only its plain "Working" is changed,
  // and only by a word given for it: the app may add "Thinking" beside it.
  if (has.words) on('ui.render', { component: 'Spinner' }, ($, e, next) =>
    e.surface === 'terminal' ? next({ ...e, props: { ...e.props, word: wordFor(e.props.mode, e.props.word) } })
      : e.props.word === 'Working' ? next({ ...e, props: { ...e.props, word: wordFor('working', e.props.word) } })
      : next(e))
  if (has.words) on('ui.render', { component: 'TurnDuration' }, ($, e, next) =>
    next({ ...e, props: { ...e.props, word: wordFor('done', e.props.word) } }))

  // Someone's own status line wins.
  if (has.statusLine) on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    if (e.props.text !== null || e.props.isManaged) return next(e)
    const { folder, branch, percent, usd } = await read($, figures)
    const { Box, Text } = $.ui.resolve(e)
    const tone = percent === null || percent < 60 ? undefined : percent < 80 ? 'warning' : 'error'
    const shown = {
      folder, branch,
      context: percent === null ? '' : `${percent}% context`,
      cost: usd === null || !has.cost ? '' : `~$${usd.toFixed(2)}`,
    }
    const parts = BRAND.statusLine.filter(part => shown[part])
    if (parts.length === 0) return next(e)
    return (
      <Box>
        {parts.flatMap((part, i) => [
          ...(i > 0 ? [<Text key={`${part}-dot`} dimColor> · </Text>] : []),
          part === 'context' && tone ? <Text key={part} color={tone}>{shown[part]}</Text> : <Text key={part} dimColor>{shown[part]}</Text>,
        ])}
      </Box>
    )
  })
}
