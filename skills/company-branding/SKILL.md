---
name: company-branding
description: Build a company's Claude Code look from its brand - terminal and app colours, logo on the start screen, message blocks, status line and working words - as a plugin the whole team can install. Use when someone wants Claude Code to match their company or a client's brand, asks for a branded or company theme, or wants to change a look built with Company Branding.
---

# Company Branding

One `brand.json` in, one `<company>-look` plugin out. The script does the colour maths; your job is to find the brand, show it, and get a yes before anyone installs it.

## 1. Find the brand

Look before you ask: a design guide, a Tailwind or CSS theme, a press kit, the company's site. You need:

- `name` and `primary`, a six-digit hex colour. These two are enough to build.
- A PNG logo for dark backgrounds and one for light, about 400 pixels wide. Turn an SVG into a PNG with whatever the machine has. Use the official files, unchanged: never redraw or recolour a logo.
- The symbol alone as a one-colour SVG, if they have one. The desktop app draws it faint behind the chat.

Ask only for what you can't find. Everything else has a default, so build first and let the person react to the preview. Then use these, and only when asked:

- Too much or too little: `strength`. Change this before any single colour.
- "I don't want the …": `parts`, or `statusLine` for one figure in it.
- Accessibility rules: `contrast: "high"`. Say what `low` costs before you set it.
- `font`, `sound` and `background.animation` stay off unless the person asks for them.

Write `brand.json` beside the logos, in a folder the person keeps. `references/brand-file.md` has every field, and `examples/acme/` at the top of this plugin is a whole one.

### Working words

Claude Code shows a short word while it works, such as "Baking…". Ask one question: keep Claude Code's own words, or have some written for the company? For the second, offer three sets, each with two or three real samples made for this company:

- **Plain:** what its people say about their work. A property firm: "Checking the details".
- **Playful:** its trade, with a light touch. A popcorn maker: "Shaking the pan".
- **Funny:** jokes its people would get. A property firm: "Blaming the last contractor".

Then write one to three words for each phase in the set they pick, or use their own. If they keep Claude Code's words, or don't answer, leave `words` out.

- Each one must still fit what Claude is doing then, and read well before "…". `done` must read well before "for 12s".
- Keep to about three words. People see these all day, so a joke has to stand the tenth time.
- Nothing about customers, staff by name, or anything that would look bad in a shared screen.

## 2. Build

```
node <this skill's folder>/scripts/build.mjs <brand.json> --check --json
node <this skill's folder>/scripts/build.mjs <brand.json> --out <folder> --json
```

`--check` lists every problem with its field; fix them all, then build.

The desktop and mobile apps need `make-colors.js`, which comes with Claude Code's own `plugin-authoring` skill. Load that skill first and the script finds the file, or pass it with `--make-colors <path>`. If the answer says `"desktop": { "included": false }`, the look covers the terminal alone; say so.

The script moves any colour that can't be read and prints what it moved. Tell the person about each one that was theirs.

## 3. Show it

Open `<company>-look-preview.html`, which shows the terminal and the desktop app in both modes, and wait for a yes. To change something, edit `brand.json` and build again. Never edit the built plugin: the next build writes over it.

## 4. Check it

```
claude plugin validate <folder>/<company>-look
claude plugin test <folder>/<company>-look
claude --plugin-dir <folder>/<company>-look
```

The last one opens a session with the look on. The person then types `/theme` and picks the company's name, since a plugin can't pick a theme for them. In `/config` they can switch off any part for themselves.

## 5. Share it

Ask who it is for. For the company's own people, publish it to their organization's plugin library, or a private repository. Make it public only when they say so in those words: it carries their logo.
