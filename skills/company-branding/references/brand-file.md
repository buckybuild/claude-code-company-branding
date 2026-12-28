# The brand file

Only `name` and `primary` are required. Colours are six-digit hex. Paths are relative to the file. Use one line per string, with no control characters or Unicode line or paragraph separators. Use regular files of at most 200,000 bytes for each PNG and SVG. `brand.schema.json` holds the same rules for editors and agents: name it in `$schema`, and check a file with `build.mjs <brand.json> --check`.

## The brand

| Field | What it is | Left out |
|---|---|---|
| `name` | The company name, as it writes it | Required |
| `primary` | The main brand colour | Required |
| `accent` | Links, borders and the working line, if not `primary` | `primary` |
| `slug` | Short name for files and the plugin, 1 to 52 lowercase letters, digits and internal hyphens. Avoid Windows device names including `con`, `prn`, `aux`, `nul`, `com1` to `com9` and `lpt1` to `lpt9` | Made from `name` |
| `version` | The plugin's version. Raise it for each release | `0.1.0` |
| `license` | An SPDX id, such as `MIT` | None written |
| `logo.onDark`, `logo.onLight` | PNG logos for dark and light backgrounds, with a valid signature and positive IHDR dimensions | The name in bold |
| `logo.mark` | A one-colour SVG of the symbol alone, drawn faint behind the chat in the apps. Plain shapes only | Nothing behind the chat |
| `logo.rows`, `logo.columns` | Size on the start screen, in terminal cells | Fit each picture separately around 3 rows, up to 48 columns and 12 rows |
| `logo.letters` | Lines of text for terminals that can't show pictures | The name in bold |

Supply 1 to 12 rows or 2 to 80 columns to override the fit. The preview estimates a cell at 8 by 16 pixels. The terminal fills that box, so extreme shapes can stretch. The builder warns about these.

Give the SVG a `viewBox`. Use paths, rectangles, circles, ellipses, lines, polylines, polygons and groups with transforms. Use plain fill and stroke attributes. The builder keeps `none` and paints the rest in one colour. It reports omitted titles, descriptions and export details. Styles, links, scripts and other unsupported markup stop the build. Keep the shapes within 40,000 characters.

## How it looks

| Field | Choices | Left out |
|---|---|---|
| `strength` | `subtle`, `balanced` or `bold`: page tint, message colour and mark together | `balanced` |
| `contrast` | The least contrast text may have: `low` (3:1), `standard` (4.5:1) or `high` (7:1). The apps refuse anything lower. Under 4.5:1 is hard to read for many people | `standard` |
| `background.position` | `center`, `bottom-right` or `top-right`. The centre is the window's: the apps don't say if the sidebar is open | `center` |
| `background.opacity` | 1 to 40, in percent. The app's panels then soften it | Set by `strength` |
| `background.size` | 10 to 100 percent of the window's shorter side | `50` |
| `background.animation` | `none`, `drift` or `breathe`. Slow, and off for anyone who asked for less motion | `none` |
| `font.family`, `font.headingFamily` | `sans`, `serif`, `mono`, `code` or `cursive`, for messages in the desktop app. A company's own font can't be loaded | The app's |
| `font.headingWeight` | `regular`, `medium`, `semibold` or `bold` | The app's |
| `font.size` | 11 to 28 points | The app's |

## What it does

| Field | What it is | Left out |
|---|---|---|
| `parts.logo`, `parts.messages`, `parts.statusLine`, `parts.background`, `parts.words` | `false` leaves that part out for everyone | `true` |
| `statusLine` | Any of `folder`, `branch`, `context`, `cost`, in the order to show | All four |
| `sound.style` | `soft`, `bell` or `wood`: short sounds the desktop app makes itself. Nobody hears one until they press the speaker in the session's title bar. No sound files | `soft` |
| `sound.on` | Any of `send`, `done`, `ask`, `error` | `done`, `ask`, `error` |
| `sound.ambience` | `none`, `rain` or `room` | `none` |
| `words.requesting`, `words.thinking`, `words.tool-input`, `words.tool-use`, `words.responding` | Words for what Claude is doing in the terminal | Claude Code's own |
| `words.working` | Replaces "Working" in the desktop app, where it names no step. Avoid "Thinking", which the app may add beside it | "Working" |
| `words.done` | Closes a turn: "**Done** for 12s" | Claude Code's own |

When `parts.logo` or `parts.background` is off, the builder skips the corresponding picture files. There is no sound at all without a `sound` field. Without `words`, Claude Code keeps its own.

## Exact colours

| Field | What it is | Left out |
|---|---|---|
| `terminal.dark`, `terminal.light` | Set any of `text`, `accent`, `userBlock`, `replyBlock`, `quiet`, `faint`, `success`, `warning`, `error` | Worked out from `primary` |
| `app.dark`, `app.light` | Desktop and mobile greys: `surface-0` to `surface-3`, `text-primary`, `text-secondary`, `text-muted` | Tints of `primary` |

Terminal text ends up at the `contrast` you chose, or better, on every block. The terminal's own background can't be read, so the check uses `#1E1E1E` and `#FFFFFF`. If a fixed `text` misses the target there, change it or leave it out. The JSON result gives the minimum for each mode in `lowest`. A note flags accents within 24 of a status colour on each RGB channel.

## What each person can change

Every part a look is built with becomes a switch in that person's `/config`: logo, messages, status line, cost, background mark, movement, words, font and sound. They can switch a part off for themselves. They can't switch on one the company left out.

With messages on, the look reads the chat once on startup to find past answers. It keeps a 96-bit fingerprint per distinct answer (about 19 bytes each in JSON) and scans that list on redraw. Summaries stay plain. Other rows with exactly the same text as an answer can match too. With messages off it skips history and answer storage. With the status line off it skips usage and Git. Only `branch` needs Git.

Permission prompts always keep Claude's own look. Claude Code doesn't let a theme touch them.
