# Livery

Claude Code in your company's colours, from one brand file.

![Acme's look, dark and light](docs/acme.png)

A livery is a company's colours on its trucks and planes. This puts them on Claude Code: your logo on the start screen, your colours in the terminal and the apps, message blocks, a status line, and your own working words. The result is a plugin your whole team can install.

## Use it

Install Livery in Claude Code, then ask for it:

> Make a Claude Code look for our company.

Claude finds your brand, builds the plugin and shows you a preview before anything is installed.

Or run it yourself with Node 20 or later:

```
node skills/livery/scripts/livery.mjs examples/acme/brand.json --out out
```

The smallest brand file:

```json
{ "name": "Acme", "primary": "#C2410C" }
```

[Every field](skills/livery/references/brand-file.md) · [The Acme sample](examples/acme/brand.json)

## What it covers

| | Terminal | Desktop and mobile apps |
|---|---|---|
| Colours, dark and light | Yes | Yes |
| Your messages in brand colours | Yes | Yes |
| Logo, answer blocks, status line, working words | Yes | No |

**Text stays readable.** Any brand colour works, even yellow. Livery moves the ones that can't be read until they reach 4.5:1, and tells you which.

## Good to know

- Each person picks the theme once, in `/theme`. A plugin can't do that for them.
- Logos show as pictures in Ghostty and kitty. Other terminals show letters.
- A `statusLine` someone already has stays.
- App colours need `make-colors.js`, which comes with Claude Code's `plugin-authoring` skill. Claude passes it in for you.
- The look runs `git branch` to show your branch. It sends nothing anywhere.
- It builds on Claude Code's mods, which are new and may change.

## Work on it

```
node --test tests/livery.test.mjs
node skills/livery/scripts/livery.mjs examples/acme/brand.json --out out && claude plugin test out/acme-look
```

## License

[MIT](LICENSE). It covers Livery, not the logos or names of companies that use it.

Livery is an independent project. It is not made or endorsed by Anthropic. Claude is a trademark of Anthropic.
