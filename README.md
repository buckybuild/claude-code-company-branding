# Coding Tool Company Branding

Put your company's brand on your coding tool, from one brand file. Works with Claude Code.

![The same question asked in plain Claude Code, then with the look of Popcorn, a made-up company](docs/demo.gif)

It adds your logo to the start screen, your colours in the terminal and the apps, message blocks, a status line, and your own working words. The result is a plugin your whole team can install. Popcorn and the other sample companies are made up.

The preview you see before you say yes, here for Acme:

![Acme's look in the terminal and the desktop app, dark and light](docs/acme.png)

## Set it up for your company

Open your company's repository in Claude Code, in the terminal or the desktop app, and paste this:

```
Set up a Claude Code look for our company in this repository.

In a temporary folder outside this repository, run
git clone --branch v0.6.0 --depth 1 https://github.com/buckybuild/coding-tool-company-branding
Read skills/company-branding/SKILL.md in that checkout and follow it.

- Scan this repository for our name, colours, logos and tone of voice. Tell me what you
  found. If there are several brands, ask which one to use.
- Keep Claude Code's working words. Show me the preview and wait for my yes.
- Then set it up so everyone who works in this repository gets it.
- Don't commit, push or publish anything until I say so.
```

Claude finds your brand, shows you a preview, and puts the look in `.claude/skills/`. You need Node 20 or later. Tested with Claude Code 2.1.358; update if the look doesn't show.

**What your teammates do:** pull, open the repository in Claude Code, and trust it. There is nothing to install. In a terminal, they type `/theme` once and pick your company's name.

### Other ways

To make looks often, install the tool, then ask "Make a Claude Code look for our company":

```
/plugin install company-branding --marketplace buckybuild/coding-tool-company-branding
```

Or run it yourself with Node 20 or later:

```
node skills/company-branding/scripts/build.mjs brand.json --repo .
```

The smallest brand file:

```json
{ "name": "Acme", "primary": "#C2410C" }
```

Everything else is optional. Say how strong the look is, turn parts off, or ask for more:

```json
{
  "name": "Northbank",
  "primary": "#12372A",
  "strength": "subtle",
  "contrast": "high",
  "statusLine": ["folder", "branch", "context"],
  "background": { "position": "bottom-right" }
}
```

The same tool at `"strength": "bold"`, for a louder company:

![Popcorn's look in the terminal and the desktop app](docs/popcorn.png)

[Every field](skills/company-branding/references/brand-file.md) · [The Acme sample](examples/acme/brand.json)

## What it covers

| | Terminal | Desktop and mobile apps |
|---|---|---|
| Colours, dark and light | Yes | Desktop yes; mobile not yet tested |
| Your messages in brand colours | Yes | Desktop yes; mobile not yet tested |
| Faint mark behind the chat | No | Desktop yes; mobile not yet tested |
| Logo, answer blocks, status line | Yes | No |
| Working words | Yes | One, on desktop: in place of "Working" |
| Message font, sounds, moving mark (all off unless you ask) | No | Desktop yes |

**Text stays readable.** Any brand colour works, even yellow. In the terminal and in your messages, Company Branding moves the ones that can't be read until they reach 4.5:1, or the level you choose, and tells you which. It refuses a fixed text colour that misses the target on the assumed terminal background. It lists any small misses in the desktop app's own buttons and labels.

**Words that sound like you.** While Claude works it shows a short word. Keep its own, or ask for some written for your company: plain, playful or funny. A popcorn maker might see "Shaking the pan…", then "Popped for 12s".

**Each person keeps a say.** Anyone can switch off a part for themselves in `/config`, and keep the rest.

## Good to know

- Each person picks the terminal theme once, in `/theme`. The builder leaves repository settings alone.
- A look in a repository loads when Claude Code opens the top folder, not one inside it. Some organizations block plugins in repositories.
- Anyone can turn it all off for themselves: `claude plugin disable <company>-look@skills-dir --scope local`.
- Logos show as pictures in Ghostty and kitty. Other terminals show letters.
- A `statusLine` someone already has stays.
- App colours need `make-colors.js`, which comes with Claude Code's `plugin-authoring` skill and isn't ours to include. Load that skill first. If the builder can't find your copy, pass its path with `--make-colors`.
- Fonts are generic families, and sounds are made by the app: Claude Code takes no font or sound files.
- The look runs `git branch` only when the status line includes the branch. It sends nothing anywhere.
- It builds on Claude Code's mods, which are new and may change.

## Rebuild a look

Change the brand file and run the same command again. Keep `.company-branding.json` with the plugin. It records which files the builder wrote and their hashes. Extra files stay. If you edited a generated file, the build stops. Save your changes elsewhere and restore or remove the file before trying again. Older looks without a record are recognised by their hooks and plugin files. On that first upgrade, save any edits to the generated files yourself.

For a shared look, check the Git warnings. Share the brand file, source logos and whole plugin together. A failed Git check means the list of ignored files is unknown.

## Work on it

```
node --test tests/build.test.mjs
node skills/company-branding/scripts/build.mjs examples/acme/brand.json --out out && claude plugin test out/acme-look
```

## License

[MIT](LICENSE). It covers Company Branding, not the logos or names of companies that use it.

Company Branding is an independent project. It is not made or endorsed by Anthropic. Claude is a trademark of Anthropic.

## Who makes this

Made by [Bucky](https://buckybuild.com/en?utm_source=github&utm_medium=readme&utm_campaign=company-branding). We help cities and builders see what can be built on a property, and we use this on our own team.
