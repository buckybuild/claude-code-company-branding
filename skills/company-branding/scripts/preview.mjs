// One page that shows the terminal and the desktop app, dark and light, before anyone installs the look.
import { GROUND } from './palette.mjs'

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const pick = (brand, phase, or) => esc(brand.words[phase]?.[0] ?? or)

const FONT = { sans: 'system-ui,sans-serif', serif: 'ui-serif,Georgia,serif', mono: 'ui-monospace,Menlo,monospace', code: 'ui-monospace,Menlo,monospace', cursive: 'cursive' }
const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 700 }

function terminal(brand, theme, mode) {
  const c = theme.overrides
  const { parts } = brand
  const logo = brand.logo[mode === 'dark' ? 'onDark' : 'onLight']
  const mark = logo
    ? `<img alt="${esc(brand.name)}" style="width:${logo.size.columns * 8}px;height:${logo.size.rows * 16}px;max-width:100%" src="data:image/png;base64,${logo.bytes.toString('base64')}">`
    : brand.logo.letters?.length ? `<pre><b>${brand.logo.letters.map(esc).join('\n')}</b></pre>` : `<b>${esc(brand.name)}</b>`
  const block = color => (parts.messages ? `class="block" style="background:${color}"` : 'class="plain"')
  const word = (phase, or) => (parts.words ? pick(brand, phase, or) : or)
  const figures = { folder: esc(brand.slug), branch: 'main', context: `<span style="color:${c.warning}">64% context</span>`, cost: '~$1.20' }
  return `<section style="background:${GROUND[mode]};color:${c.text}">
  ${parts.logo ? `<div class="logo">${mark}</div>` : ''}
  <div ${block(c.userMessageBackground)}><span style="color:${c.subtle}">&gt;</span> Which tests fail on main?</div>
  <p><span style="color:${c.inactive}">●</span> Running the suite.</p>
  <p style="color:${c.inactive}">● Bash(npm test)<br><span style="color:${c.error}">&nbsp;&nbsp;1 failed</span>, <span style="color:${c.success}">41 passed</span></p>
  <div ${block(c.bashMessageBackgroundColor)}>● One: <span style="color:${c.permission}">checkout.test.ts</span>. The total leaves out shipping.</div>
  <p style="color:${c.inactive}">✻ ${word('done', 'Baked')} for 12s</p>
  <p style="color:${c.claude}">✻ ${word('thinking', 'Thinking')}…</p>
  <div class="prompt" style="border-top:1px solid ${c.promptBorder};border-bottom:1px solid ${c.promptBorder}">&gt; <span style="color:${c.subtle}">Fix it</span></div>
  ${parts.statusLine ? `<p style="color:${c.inactive}">${brand.statusLine.map(part => figures[part]).join(' · ')}</p>` : ''}
</section>`
}

/** A sketch of the desktop app: its real colours and mark, in a simpler layout. */
function desktop(brand, app, scene, mode) {
  const inputs = app.theme.inputs[mode]
  const isDark = mode === 'dark'
  // The gray stops for these anchors in make-colors.js.
  const [side, page, box, text, secondary, muted] = (isDark ? [900, 850, 830, 50, 200, 400] : [20, 10, 0, 900, 600, 400])
    .map(stop => inputs[`gray-${stop}`])
  // A page of its own, so each sketch reads its own mode; the app's panels let about two fifths of the mark through.
  const art = scene && scene
    .replace('@media (prefers-color-scheme:dark)', isDark ? '@media all' : '@media not all')
    .replace('<svg ', '<svg width="100%" height="100%" ')
  const { family, size, headingFamily, headingWeight } = brand.font ?? {}
  const type = `font-family:${FONT[family ?? 'sans']};font-size:${size ?? 15}px`
  const heading = `font-family:${FONT[headingFamily ?? family ?? 'sans']};font-weight:${WEIGHT[headingWeight ?? 'semibold']}`
  const bubble = inputs['bg-user-message'] ?? (isDark ? '#FFFFFF14' : '#0000000D')
  return `<section class="app" style="background:${page};color:${text}">
  ${art ? `<iframe title="Background mark" sandbox tabindex="-1" srcdoc="${esc(`<style>html,body{margin:0;height:100%;overflow:hidden;opacity:.7}</style>${art}`)}"></iframe>` : ''}
  <aside style="background:${side};color:${secondary}"><b>New</b><br>Fix the checkout<br>Release notes</aside>
  <div class="chat" style="${type}">
    <div class="bubble" style="background:${bubble};color:${inputs['text-user-message'] ?? text}">Which tests fail on main?</div>
    <p style="${heading}">One test fails</p>
    <p><u>checkout.test.ts</u>: the total leaves out shipping.</p>
    <p style="color:${muted}">${brand.parts.words ? pick(brand, 'working', 'Working') : 'Working'} 4s</p>
    <div class="box" style="background:${box};color:${muted}">Type / for commands</div>
  </div>
</section>`
}

export const preview = (brand, themes, app, scene) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(brand.name)} look</title>
<style>
body{margin:0;padding:32px;background:#d9d9d6;color:#1a1a1a;font:14px/1.55 ui-monospace,Menlo,monospace}
main{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr))}h2{font:600 15px system-ui,sans-serif;margin:0 0 12px}main+h2{margin-top:32px}
section{padding:24px;border-radius:10px;min-width:0}p{margin:14px 0}pre{margin:0;font:inherit;line-height:1.1}
.logo{margin-bottom:20px}.block{padding:20px 10px;margin:14px 0}.plain{margin:14px 0}.prompt{padding:6px 0;margin-top:14px}
.app{position:relative;display:flex;padding:0;overflow:hidden;min-height:400px;font-family:system-ui,sans-serif}.app iframe{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}
aside{position:relative;width:128px;flex:none;padding:20px 16px;font-size:13px;line-height:2}.chat{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;padding:24px}.bubble{align-self:flex-end;padding:10px 14px;border-radius:12px}.box{margin-top:auto;padding:12px 14px;border-radius:12px;border:1px solid #8884;font-size:14px}.missing{font:15px/1.5 system-ui,sans-serif;max-width:60ch}
</style>
<h2>Terminal</h2>
<main>${['dark', 'light'].map(mode => terminal(brand, themes[mode], mode)).join('\n')}</main>
<h2>Desktop app</h2>
${app ? `<main>${['dark', 'light'].map(mode => desktop(brand, app, scene, mode)).join('\n')}</main>` : '<p class="missing">Not in this build. The desktop and mobile apps need make-colors.js, which comes with Claude Code. Load its plugin-authoring skill, then build again.</p>'}
</html>
`
