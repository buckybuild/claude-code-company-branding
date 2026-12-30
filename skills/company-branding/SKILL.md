---
name: company-branding
description: Build a company's Claude Code look from its brand - terminal and app colours, logo on the start screen, message blocks, status line and working words - as a plugin the whole team can install. Use when someone wants Claude Code to match their company or a client's brand, asks for a branded or company theme, or wants to change a look built with Company Branding.
---

# Company Branding

One `brand.json` in, one `<company>-look` plugin out. The script does the colour maths; your job is to find the brand, show it, and get a yes before anyone installs it.

## 1. Find the brand

Look before you ask. If the repository holds more than one brand, ask which one to use before choosing colours or logos. In a repository, search in this order and stop when you have what you need:

1. A design guide or brand document, and `brand.json` from an earlier look.
2. Colours: a Tailwind theme, CSS variables (`--color-primary`, `--brand`), a design-token file, `theme-color` in the HTML or web manifest.
3. Logos: `logo`, `wordmark`, `icon`, `favicon` and `brand` in file names, in `public`, `static`, `assets` and `docs`.
4. Name and voice: the README, page titles and marketing copy.

Then the company's site, if the repository or the person names it. Say in a line or two what you found and where. You need:

- `name` and `primary`, a six-digit hex colour. These two are enough to build.
- A PNG logo for dark backgrounds and one for light, about 400 pixels wide. Turn an SVG into a PNG with whatever the machine has. Use the official files, unchanged: never redraw or recolour a logo. With only one, use it where it can be read and leave the other out: the name shows there in bold. Tell them which one is missing.
- The symbol alone as a one-colour SVG, if they have one. The desktop app draws it faint behind the chat.

Ask only for what you can't find. Everything else has a default, so build first and let the person react to the preview. Then use these, and only when asked:

- Too much or too little: `strength`. Change this before any single colour.
- "I don't want the …": `parts`, or `statusLine` for one figure in it.
- Accessibility rules: `contrast: "high"`. Say what `low` costs before you set it.
- `font`, `sound` and `background.animation` stay off unless the person asks for them.

Write `brand.json` beside the logos, in `.claude/branding/` of the repository, or a folder the person keeps. `references/brand-file.md` has every field, and `examples/acme/` at the top of this plugin is a whole one.

Keep Claude Code's own working words for the first preview unless the brand already supplies some.

## 2. Build

Load Claude Code's own `plugin-authoring` skill first. The desktop and mobile apps need its `make-colors.js`, and the script finds that file once the skill has loaded.

```
node <this skill's folder>/scripts/build.mjs <brand.json> --check --json
node <this skill's folder>/scripts/build.mjs <brand.json> --out <folder> --json
```

`--check` lists every problem with its field; fix them all, then build.

Use a temporary folder for `--out`, outside any repository: this build is for the preview and the checks. If the script doesn't find `make-colors.js`, pass it with `--make-colors <path>`. If the answer says `"desktop": { "included": false }`, the look covers the terminal alone; say so.

Review `notes` before showing the preview. Point out a narrow or stretched logo and try a better fitting official one or use letters. Check anything left out of the SVG. If an accent looks like a status colour, show the two in that mode. Offer a different `accent` or change that status colour in `terminal.dark` or `terminal.light` only if they want it. A note doesn't block the build.

`lowest.dark` and `lowest.light` give the minimum terminal text contrast. The script moves any colour that can't be read and prints what it moved. Tell the person about each one that was theirs. `desktop.notes` lists small contrast misses in the app's own parts: mention one only when it names text (`text-…` or `on-…`), and leave them unless the person minds.

## 3. Show it

Open `<company>-look-preview.html`, which shows the terminal and the desktop app in both modes, and wait for a yes. To change something, edit `brand.json` and build again. Never edit the built plugin. A rebuild keeps added files and stops on changes to files listed in `.company-branding.json`. Save edits elsewhere before restoring or removing the changed files. When upgrading an older look without that list, save any edits first. The builder recognises the old hooks and replaces the generated files.

### Working words

Claude Code shows a short word while it works, such as "Baking…". After the preview, offer company words as an option. If they want them, show two or three samples of each kind for this company and rebuild the preview with their choice.

- **Plain:** what its people say about their work. A property firm: "Checking the details".
- **Playful:** its trade, with a light touch. A popcorn maker: "Shaking the pan".
- **Funny:** jokes its people would get. A property firm: "Blaming the last contractor".

Then write one to three words for each phase in the set they pick, or use their own: `requesting`, `thinking`, `tool-input`, `tool-use`, `responding`, `working` (the desktop app) and `done`. For "you pick", use Plain. If they keep Claude Code's words, or don't answer, leave `words` out.

- Each one must still fit what Claude is doing then, and read well before "…". `done` must read well before "for 12s".
- Keep to about three words. People see these all day, so a joke has to stand the tenth time.
- Nothing about customers, staff by name, or anything that would look bad in a shared screen.

## 4. Check it

```
claude plugin validate <folder>/<company>-look
claude plugin test <folder>/<company>-look
claude --plugin-dir <folder>/<company>-look
```

The first two are yours to run. The validator may mention a missing icon, licence or install line: those matter only for Anthropic's public directory. The last one is for the person, if they want to try the look before sharing it: it opens a session with the look on. They then type `/theme` and pick the company's name, since a plugin can't pick a theme for them. In `/config` they can switch off any part for themselves.

## 5. Share it

If they asked for the look in a repository, do that. Otherwise ask who it is for.

### Everyone who works in a repository

This is the easiest for a team: nobody installs anything. After the yes to the preview:

```
node <this skill's folder>/scripts/build.mjs <brand.json> --repo <repository's top folder> --json
```

It writes `.claude/skills/<company>-look/`, which Claude Code loads for anyone who opens that folder and trusts it. It leaves the plugin's tests out, so the repository's own test run doesn't meet them; section 4 checked them already. Then:

1. If `repo.gitError` is present, Git couldn't check sharing. Fix that and run again. If `repo.ignored` lists files, git leaves them out and nobody else gets them. Offer the smallest `.gitignore` change. Git can't let a file back in when its folder is ignored, so a `.claude/` line becomes:

   ```
   .claude/*
   !.claude/branding/
   !.claude/skills/
   .claude/skills/*
   !.claude/skills/<company>-look/
   ```

   If they already share other skills, leave out the fourth line. Also check patterns such as `*.png`. Include the brand file and all the logos in the repository. Build again until `repo.ignored` is empty.
2. Add three lines to the repository's README or contributing guide: open the top folder in Claude Code, trust it, type `/theme` and pick **<Company>**, or **<Company> light** on a light background.
3. Show the list of changed files. `claude plugin list` in that folder shows `<company>-look@skills-dir` once the person has trusted it. Commit or open a pull request only when they say so. Nobody gets the look until it is on the branch they use.

To change it later, edit the brand file and run the same command. Teammates get it with their next pull and a new session.

### The whole company, in every folder

Publish it to their organization's plugin library, or a private repository.

Make a look public only when they say so in those words: it carries their logo.

## 6. Finish

Tell them, in a few lines: what is on, what is missing (a logo, the desktop colours), what each teammate does, and what they still have to do themselves.
