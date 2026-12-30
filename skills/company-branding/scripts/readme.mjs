// The built look's own README: how a teammate turns it on, and the parts this look has.

export function readme({ name, slug, statusLine }, plugin, has, hasApp, isInRepo) {
  // Keep company punctuation out of Markdown links and HTML.
  name = name.replace(/[^\p{L}\p{M}\p{N} .,'’-]/gu, c => `&#${c.codePointAt(0)};`)
  const figures = { folder: 'folder', branch: 'branch', context: 'how full the chat is (amber at 60%, red at 80%)', cost: 'an estimated cost' }
  const parts = [
    has.logo && "**Start screen:** the logo above Claude's. A picture in Ghostty and kitty, letters elsewhere.",
    has.messages && "**Messages:** in the terminal, yours and Claude's final answers sit in blocks. Notes between steps stay plain.",
    has.statusLine && `**Status line:** ${statusLine.map(part => figures[part]).join(', ')}. If you already set a \`statusLine\`, yours stays.`,
    has.words && `**Working words:** ${name}'s own, while Claude works.`,
    has.background && '**Apps:** the mark, faint, behind the chat.',
    has.sound && "**Sounds:** off until you press the speaker in the desktop app's title bar.",
  ].filter(Boolean)
  const on = isInRepo
    ? `1. Open this repository's top folder in Claude Code, and trust it when asked. There is nothing to install.
2. In a terminal, type \`/theme\` and pick **${name}**, or **${name} light** on a light background. Skip this if the colours are there already.

Not there? Start Claude Code from the top folder, not one inside it, and run \`claude plugin list\`: it should show \`${plugin}@skills-dir\`. Some organizations block plugins in a repository; ask your administrator.`
    : `1. Install the plugin from wherever your company shares it.
2. In a terminal, type \`/theme\` and pick **${name}**, or **${name} light** on a light background. A plugin can't pick it for you.`
  return `# ${name} look

Claude Code in ${name}'s colours.

## Turn it on

${on}
${hasApp ? '\nThe desktop app takes the colours by itself.\n' : ''}
${parts.length ? `## What you get\n\n${parts.map(part => `- ${part}`).join('\n')}\n\n` : ''}## Leave some of it out

- **One part:** type \`/config\` in a terminal and find this plugin's switches. It changes nothing for anyone else.
${isInRepo ? `- **All of it:** \`claude plugin disable ${plugin}@skills-dir --scope local\`\n` : ''}
## Change it

Built with [Company Branding](https://github.com/buckybuild/coding-tool-company-branding). Change the brand file and build again; don't edit these files by hand.
`
}
