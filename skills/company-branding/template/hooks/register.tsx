import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Figures } from '../types'
import { APP_COLORS, BRAND, SCENE } from './brand'
import { answersIn, isAnswer, tailOf, toneOf, wordFor } from './look'

const KEEP = 200
const answers = atom({ plugin: '__PLUGIN__', key: 'answers' } as const, [], { shape: 'answers-1' })
const figures = atom({ plugin: '__PLUGIN__', key: 'figures' } as const, { folder: '', branch: '', percent: null, usd: null }, { shape: 'figures-1' })

async function readPlace($: EngineInterface): Promise<Pick<Figures, 'folder' | 'branch'>> {
  const cwd = await $.session.cwd()
  const folder = cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? cwd
  try {
    const { exitCode, stdout } = await $.process.run(['git', '--no-optional-locks', 'branch', '--show-current'], { cwd, timeoutMs: 2000 })
    const branch = exitCode === 0 ? stdout.trim() : ''
    return { folder, branch: branch === 'gitbutler/workspace' ? 'GitButler' : branch }
  } catch {
    return { folder, branch: '' }
  }
}

export const register: Register = on => {
  const pictures: { dark?: string; light?: string } = {}

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (APP_COLORS) {
      try {
        await $.theme.set(SCENE ? { colors: APP_COLORS, backdrop: { scene: 'mark', glass: { blur: 0 } } } : { colors: APP_COLORS })
      } catch {
        // An older app may refuse the backdrop, or colours altogether.
        await $.theme.set({ colors: APP_COLORS }).catch(() => undefined)
      }
    }
    try {
      const past = answersIn(await $.session.messages())
      if (past.length > 0) await update($, answers, list => [...new Set([...list, ...past])].slice(-KEEP))
      const place = await readPlace($)
      const { context, cost } = await $.session.usage()
      await update($, figures, () => ({ ...place, percent: context.percent ?? null, usd: cost?.usd ?? null }))
    } catch {
      // The look still draws; blocks and figures fill in from the next turn.
    }
    return started
  })

  on('session.measure', async ($, e, next) => {
    await update($, figures, f => ({ ...f, percent: e.context.percent ?? f.percent, usd: e.cost?.usd ?? f.usd }))
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (e.reason === 'answer' && e.answer.trim()) await update($, answers, list => [...new Set([...list, tailOf(e.answer)])].slice(-KEEP))
      const place = await readPlace($)
      await update($, figures, f => ({ ...f, ...place }))
    }
    return next(e)
  })

  // The logo stands apart, above Claude's own.
  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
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
    const picture = canDraw && tone ? pictures[tone] : undefined
    const letters = BRAND.letters.length > 0 ? BRAND.letters : [BRAND.name]
    return (
      <Box flexDirection="column">
        <Box flexDirection="column" marginTop={1} marginBottom={2} paddingLeft={1}>
          {picture ? <Image source={{ png: picture }} columns={BRAND.size.columns} rows={BRAND.size.rows} alt={BRAND.name} /> : letters.map(l => <Text key={l} bold>{l}</Text>)}
        </Box>
        {claude}
      </Box>
    )
  })

  // Theme colours, not hex, so blocks follow whichever theme is picked in /theme.
  // Claude Code leaves a blank line above each message, so blocks pad only the bottom.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const row = await next(e)
    // Task notices and other agents' messages keep their own look.
    if (e.surface !== 'terminal' || !row || e.props.task || e.props.from) return row
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column" backgroundColor="userMessageBackground" paddingX={1} paddingBottom={1} marginTop={1}>{row}</Box>
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal' || !row || !isAnswer(e.props.text, await read($, answers))) return row
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column" backgroundColor="bashMessageBackgroundColor" paddingX={1} paddingBottom={1} marginTop={1}>{row}</Box>
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (!SCENE || e.props.plugin !== '__PLUGIN__' || (e.surface !== 'desktop' && e.surface !== 'mobile')) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={SCENE} alt="" />
  })

  // The desktop app names the step it is on, such as "Creating notes.md". Only its plain "Working" is changed,
  // and only by a word given for it: the app may add "Thinking" beside it.
  on('ui.render', { component: 'Spinner' }, ($, e, next) =>
    e.surface === 'terminal' ? next({ ...e, props: { ...e.props, word: wordFor(e.props.mode, e.props.word) } })
      : e.props.word === 'Working' ? next({ ...e, props: { ...e.props, word: wordFor('working', e.props.word) } })
      : next(e))
  on('ui.render', { component: 'TurnDuration' }, ($, e, next) =>
    next({ ...e, props: { ...e.props, word: wordFor('done', e.props.word) } }))

  // Someone's own status line wins.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    if (e.props.text !== null || e.props.isManaged) return next(e)
    const { folder, branch, percent, usd } = await read($, figures)
    if (!folder) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const tone = percent === null || percent < 60 ? undefined : percent < 80 ? 'warning' : 'error'
    return (
      <Box>
        <Text dimColor>{[folder, branch].filter(Boolean).join(' · ')}</Text>
        {percent !== null && <Text dimColor> · </Text>}
        {percent !== null && (tone ? <Text color={tone}>{percent}% context</Text> : <Text dimColor>{percent}% context</Text>)}
        {usd !== null && <Text dimColor> · ~${usd.toFixed(2)}</Text>}
      </Box>
    )
  })
}
