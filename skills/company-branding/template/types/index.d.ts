/** What the status line shows. A figure Claude Code has not reported is null. */
export type Figures = { folder: string; branch: string; percent: number | null; usd: number | null }

declare module 'claude-code' {
  interface PluginState {
    '__PLUGIN__': { answers: Shaped<string[]>; figures: Shaped<Figures> }
  }
}
