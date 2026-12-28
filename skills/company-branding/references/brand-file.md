# The brand file

Only `name` and `primary` are required. Colours are six-digit hex. Paths are relative to the file.

| Field | What it is | Left out |
|---|---|---|
| `name` | The company name, as it writes it | Required |
| `primary` | The main brand colour | Required |
| `accent` | Links, borders and the working line, if not `primary` | `primary` |
| `slug` | Short name for files and the plugin, such as `acme` | Made from `name` |
| `version` | The plugin's version. Raise it for each release | `0.1.0` |
| `license` | An SPDX id, such as `MIT` | None written |
| `logo.onDark`, `logo.onLight` | PNG logos for dark and light backgrounds, under 200 KB | The name in bold |
| `logo.mark` | A one-colour SVG of the symbol alone, drawn faint behind the chat in the apps. Plain shapes only | Nothing behind the chat |
| `logo.rows`, `logo.columns` | Size on the start screen, in terminal cells | 3 rows, and columns to fit |
| `logo.letters` | Lines of text for terminals that can't show pictures | The name in bold |
| `words.requesting`, `thinking`, `tool-input`, `tool-use`, `responding` | Words for what Claude is doing | Claude Code's own |
| `words.working` | Replaces "Working" in the desktop app, where it names no step. Avoid "Thinking", which the app may add beside it | "Working" |
| `words.done` | Closes a turn: "**Done** for 12s" | Claude Code's own |
| `terminal.dark`, `terminal.light` | Set any of `text`, `accent`, `userBlock`, `replyBlock`, `quiet`, `faint`, `success`, `warning`, `error` | Worked out from `primary` |
| `app.dark`, `app.light` | Desktop and mobile greys: `surface-0` to `surface-3`, `text-primary`, `text-secondary`, `text-muted` | Light tints of `primary`, and dark greys |

Text always ends up at 4.5:1 or better on every block, whatever you set. The terminal's own background can't be read, so the check uses `#1E1E1E` and `#FFFFFF`.
