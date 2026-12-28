// One page that shows the terminal look, dark and light, before anyone installs it.
import { readFileSync } from 'node:fs'
import { GROUND } from './palette.mjs'

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const pick = (brand, phase, or) => esc(brand.words[phase]?.[0] ?? or)

function terminal(brand, theme, mode) {
  const c = theme.overrides
  const logo = brand.logo[mode === 'dark' ? 'onDark' : 'onLight']
  const mark = logo
    ? `<img alt="${esc(brand.name)}" style="height:56px" src="data:image/png;base64,${readFileSync(logo.file).toString('base64')}">`
    : brand.logo.letters?.length ? `<pre><b>${brand.logo.letters.map(esc).join('\n')}</b></pre>` : `<b>${esc(brand.name)}</b>`
  return `<section style="background:${GROUND[mode]};color:${c.text}">
  <div class="logo">${mark}</div>
  <div class="block" style="background:${c.userMessageBackground}"><span style="color:${c.subtle}">&gt;</span> Which tests fail on main?</div>
  <p><span style="color:${c.inactive}">●</span> Running the suite.</p>
  <p style="color:${c.inactive}">● Bash(npm test)<br><span style="color:${c.error}">&nbsp;&nbsp;1 failed</span>, <span style="color:${c.success}">41 passed</span></p>
  <div class="block" style="background:${c.bashMessageBackgroundColor}">● One: <span style="color:${c.permission}">checkout.test.ts</span>. The total leaves out shipping.</div>
  <p style="color:${c.inactive}">✻ ${pick(brand, 'done', 'Baked')} for 12s</p>
  <p style="color:${c.claude}">✻ ${pick(brand, 'thinking', 'Thinking')}…</p>
  <div class="prompt" style="border-top:1px solid ${c.promptBorder};border-bottom:1px solid ${c.promptBorder}">&gt; <span style="color:${c.subtle}">Fix it</span></div>
  <p style="color:${c.inactive}">${esc(brand.slug)} · main · <span style="color:${c.warning}">64% context</span> · ~$1.20</p>
</section>`
}

export const preview = (brand, themes) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(brand.name)} look</title>
<style>
body{margin:0;padding:32px;background:#d9d9d6;font:14px/1.55 ui-monospace,Menlo,monospace;display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr))}
section{padding:24px;border-radius:10px;min-width:0}p{margin:14px 0}pre{margin:0;font:inherit;line-height:1.1}
.logo{margin-bottom:20px}.block{padding:20px 10px;margin:14px 0}.prompt{padding:6px 0;margin-top:14px}
</style>
${terminal(brand, themes.dark, 'dark')}
${terminal(brand, themes.light, 'light')}
</html>
`
