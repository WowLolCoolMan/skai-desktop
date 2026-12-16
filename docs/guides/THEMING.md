# Theming Skai Desktop

Skai Desktop's look comes from theme files: plain JSON you can open, copy, and
edit. The machine-readable [theme schema](../theme.schema.json) defines the
format; export places a copy beside your themes for editor completion.

Appearance supports theme selection, live reload, editing and duplicating user
themes, Base16/Base24 import, export, fonts, gradients, and reset. Built-in
themes remain read-only; duplicate one before editing.

## Using a theme

1. Settings → Appearance → **Open themes folder**.
2. Save a `.json` theme family there (see below), or copy one and edit it.
3. Pick it under **Light theme** or **Dark theme**. **Color theme** (Light / Dark / System) decides
   which of the two is shown; System follows your OS as it changes.

Skai watches the folder: saving a theme file updates the app straight away. **Reload themes**
re-reads everything by hand. A file with mistakes doesn't block anything: the problems are listed
under the buttons (file, key, what's wrong), and a theme that was already working stays as it was
until the file is fixed. Your picks are saved in `appearance.json`.

## Layout and motion

Settings → Appearance starts with a **preview card** that shows the current look live (heading, reading
text with inline code and a link, your message bubble, code, primary and secondary buttons), and
**Reset appearance…**, which asks first. Reset returns theme picks, fonts and every option below to the
defaults and keeps your theme and font files. The options are saved in `appearance.json`:

| Option | Values | Effect |
|---|---|---|
| `textScale` | 0.8–1.5 (Text size slider, 80–150%) | Scales all interface text (multiplies the UI font role's size) |
| `cornerStyle` | `square`, `subtle`, `default`, `round` | Corner radius scale 0, 0.5, 1, 1.5 |
| `chatWidth` | `narrow`, `default`, `wide`, `full` | Width of the reply column and your message bubble |
| `messageStyle` | `bubbles`, `flat`, `cards` | Bubbles (default); Flat swaps your bubble for an accent rule; Cards puts replies in cards too |
| `motion` | `system`, `reduce`, `full` | Follow the OS; always reduce; or keep animations even when the OS asks to reduce |
| `accent` | `null` or `#rrggbb` | Overrides the theme's accent. Swatches come from the theme's own palette, or use Custom. Text on the accent switches to white or black automatically, and a warning shows when the accent is under 3:1 |
| `animateBackground` | `true` / `false` | Slow drift of a canvas gradient (only while motion isn't reduced) |

The existing **Reduced motion** switch also stills the app, and **Interface density** keeps working as before.

## Theme gallery

Settings → Appearance opens with the **Theme gallery**: a card for every theme, showing a mini preview
(sidebar, text, accent button, and the theme's background gradient if it has one) and color swatches. Search by
name, filter by Light or Dark, and find your own themes in **Your themes** at the top. Clicking a card previews it
on the whole app, in its own light or dark scheme, without saving anything. **Apply** makes it your light or dark
theme (matching its appearance), and **Cancel** or leaving Settings ends the preview. Hover a card to see its
license.

## Built-in themes

| Family | Themes | License |
|---|---|---|
| Skai | Skai Dark, Skai Light | Original |
| Aurora, Sunset, Deep Sea, Synthwave | Dark and Light each (gradient themes) | Original |
| Skai High Contrast | High Contrast Dark, High Contrast Light (7:1) | Original |
| Catppuccin | Latte, Frappé, Macchiato, Mocha | MIT |
| Dracula | Dracula | MIT |
| Nord | Nord | MIT |
| Gruvbox | Gruvbox Dark, Gruvbox Light | MIT/X11 |
| Tokyo Night | Tokyo Night, Storm, Day | Apache-2.0 |
| Solarized | Solarized Dark, Solarized Light | MIT |
| Rosé Pine | Rosé Pine, Moon, Dawn | MIT |
| One | One Dark, One Light | MIT |
| Everforest | Everforest Dark, Everforest Light | MIT |
| Kanagawa | Kanagawa Wave, Kanagawa Lotus | MIT |
| Night Owl | Night Owl, Night Owl Light | MIT |
| Monokai | Monokai (as shipped in VS Code) | MIT |
| Ayu | Ayu Dark, Ayu Mirage, Ayu Light | Apache-2.0 |
| GitHub | GitHub Dark, GitHub Light (Primer) | MIT |

The community palettes are copied from each project's own repository and keep their copyright
(see `licenses/THEME-PALETTES.md`). Every built-in theme passes an automated contrast check: text 4.5:1 on
every background (7:1 for High Contrast), text on accent buttons 4.5:1, the focus ring (accent) 3:1, and
every gradient stop. Where a palette color had to move to pass in this app, the preset lists the change
(old color, new color, why) in its `adjusted` field. The Material Theme isn't included because no permissive
license could be confirmed.

## Appearance buttons (also in the command palette, under "Theme:")

| Button | What it does |
|---|---|
| Open themes folder | Opens `<userData>/themes/` in your file manager |
| Edit current theme | Opens the active theme's file in your default editor (your own themes; built-ins are read-only) |
| Duplicate as my theme | Copies the active theme to `my-<name>.json`, switches to the copy and opens it for editing |
| Import Base16/Base24… | Converts a [Tinted Theming](https://github.com/tinted-theming/schemes) `.yaml` scheme into a theme file and switches to it |
| Export current theme… | Saves the active theme as a standalone JSON file anywhere |
| Reload themes | Re-reads the folder (it's also watched automatically) |
| Reset to default | Resets the light and dark picks to Skai Light and GitHub Dark. Custom themes, fonts, and other appearance options are kept. |

A new profile uses Skai Light for the light scheme and GitHub Dark for the dark scheme. An existing saved theme pick, including Skai Dark, is not changed by this default.

`theme.schema.json` is written into the themes folder, and new theme files point their `$schema` at it.

## Base16 / Base24 mapping

Imported schemes use the Base16 styling guidelines. Base24 adds real bright ANSI colors.

| Base | Skai keys |
|---|---|
| base00 | `canvas`, `terminal-surface`, `ansi-black` |
| base01 | `surface`, `sidebar`, `code-surface`, `checker-a` |
| base02 | `surface-raised`, hover fills, `user-bubble`, `checker-b` |
| base03 | `border-strong` (and `border` at 55%), `syntax-comment`, `ansi-bright-black`, scrollbar |
| base04 | `text-muted`, sidebar muted/icon text, `terminal-muted` |
| base05 | `text`, `code-text`, `sidebar-text`, `terminal-text`, `ansi-white` |
| base06 | `sidebar-strong` |
| base07 | `ansi-bright-white` |
| base08 | `danger`, `diff-removed-*`, `ansi-red`, `syntax-variable` |
| base09 | `syntax-number` |
| base0A | `warning`, `ansi-yellow`, `syntax-type` |
| base0B | `success`, `diff-added-*`, `ansi-green`, `syntax-string` |
| base0C | `info`, `inline-code-text`, `attachment-text`, `ansi-cyan` |
| base0D | `accent`, `link`, `focus-ring`, selection, sidebar active, `brand-mark`, `ansi-blue`, `syntax-function` |
| base0E | `accent-strong`, `ansi-magenta`, `syntax-keyword` |
| base0F | `favorite` |
| base12–base17 (Base24) | `ansi-bright-red`, `-yellow`, `-green`, `-cyan`, `-blue`, `-magenta` (Base16 reuses the normal ones) |

`on-accent` is whichever of base00, base07, white or black contrasts most with base0D. Light or dark
comes from the scheme's `variant`, or from base00's brightness. Check the scheme's own license
before you share an imported theme.

## Where themes live

| What | Where |
|---|---|
| Built-in presets (read-only) | shipped inside the app (`apps/desktop/src/theme/presets/`) |
| Your themes | `<userData>/themes/*.json` |
| Your appearance settings | `<userData>/appearance.json` |

`<userData>` is Electron's user data folder:

- Linux: `~/.config/skai-desktop/`
- Windows: `%APPDATA%\skai-desktop\`
- macOS: `~/Library/Application Support/skai-desktop/`

## A theme family

One file holds a family: one or more themes, each light or dark. Light / Dark / System
picks a light theme and a dark theme separately, so a family usually ships one of each.

```json
{
  "$schema": "./theme.schema.json",
  "name": "Harbor",
  "author": "You",
  "license": "CC0-1.0",
  "themes": [
    {
      "name": "Harbor Night",
      "appearance": "dark",
      "colors": { "canvas": "#14181f", "surface": "#1b2029", "text": "#e6e9ef", "text-muted": "#9aa3b2", "accent": "#7cc4ff", "on-accent": "#0b1622" },
      "gradients": { "canvas": { "gradient": "linear", "angle": 135, "stops": [{ "color": "#14181f", "at": 0 }, { "color": "#1d2533", "at": 1 }] } },
      "fonts": { "reading": { "family": "Literata, Georgia", "size": 15, "lineHeight": 1.65 } }
    },
    { "name": "Harbor Day", "appearance": "light", "colors": { "canvas": "#f6f8fb", "text": "#18202d", "accent": "#0b63b6", "on-accent": "#ffffff" } }
  ]
}
```

Any key you leave out keeps the built-in Skai value for that light or dark appearance, so
a small theme only needs the colors it changes.

## Colors

Each key under `colors` sets one CSS token: `canvas` sets `--skai-color-canvas`, `ansi-red` sets
`--skai-ansi-red` and `syntax-string` sets `--skai-syntax-string`. Values can be `#rgb`, `#rgba`,
`#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()` and `hsl()`/`hsla()` with plain numbers, or `transparent`.

| Group | Keys | What they color |
|---|---|---|
| Surfaces | `canvas`, `surface`, `surface-raised`, `surface-soft` | App background, panels and cards, raised controls and menus, hover fills |
| Lines | `border`, `border-strong` | Default borders, hover or emphasized borders |
| Text | `text`, `text-muted` | Body text, secondary text |
| Accent | `accent`, `accent-strong`, `accent-text`, `on-accent` | Selection, primary actions and the focus ring; its stronger step; the accent used as text (labels, links, active tabs; defaults to `accent`, set it when the accent is under 4.5:1 on your background); text on an accent fill |
| Status | `success`, `warning`, `info`, `danger`, `danger-text`, `danger-strong`, `favorite` | Status dots and messages, error text and headings, starred items |
| Focus and selection | `focus-ring`, `selection`, `link` | Keyboard focus ring, selected text, links (default: the accent) |
| Scrollbars | `scrollbar-thumb`, `scrollbar-track` | Scrollbars |
| Depth | `overlay`, `shadow` | Backdrop behind dialogs; the color every shadow is mixed from |
| Sidebar | `sidebar`, `sidebar-text`, `sidebar-strong`, `sidebar-muted`, `sidebar-subtle`, `sidebar-icon`, `sidebar-hover`, `sidebar-history-hover`, `sidebar-active`, `sidebar-active-border`, `sidebar-border` | The left sidebar and its rows |
| Chat | `user-bubble`, `user-bubble-border`, `attachment-text` | Your message bubble, attachment chips |
| Code | `code-surface`, `code-text`, `inline-code-text`, `syntax-keyword`, `syntax-string`, `syntax-number`, `syntax-comment`, `syntax-function`, `syntax-type`, `syntax-variable`, `syntax-punctuation` | Code blocks, inline code, syntax highlighting |
| Diffs | `diff-added-surface`, `diff-added-text`, `diff-removed-surface`, `diff-removed-text` | Added and removed lines |
| Terminal | `terminal-surface`, `terminal-text`, `terminal-muted`, `ansi-black` … `ansi-white`, `ansi-bright-black` … `ansi-bright-white` | Terminal output and its 16 ANSI colors |
| Brand and media | `brand-mark`, `on-brand-mark`, `checker-a`, `checker-b`, `document-page` | App mark, transparency checkerboard, PDF/HTML preview page |

## Gradients

These surfaces can be a gradient instead of a solid color: `canvas`, `sidebar`, `toolbar`,
`rail`, `composer`, `user-bubble`, `primary-button`, `brand-mark`, `empty-state`, `backdrop`.
A plain color string works too.

```json
"gradients": {
  "canvas": { "gradient": "linear", "angle": 135, "stops": [{ "color": "#1e1e2e", "at": 0 }, { "color": "#313244", "at": 1 }] },
  "composer": { "gradient": "radial", "stops": [{ "color": "#24273a", "at": 0 }, { "color": "#1e2030", "at": 1 }] }
}
```

`gradient` is `linear`, `radial` or `conic`. `angle` (0–360°, default 180) applies to linear and conic.
`stops` has 2–8 entries with `at` from 0 to 1. Skai builds the CSS from these values itself (stops
sorted by `at`), and a surface without a gradient keeps its normal solid color.

**Gradient presets** (built in, light and dark each): **Aurora**, **Sunset**, **Deep Sea** and
**Synthwave**. These are original Skai themes, with gradients on the canvas, sidebar, primary buttons and
app mark.

**Gradient editor** (Settings → Appearance → Gradients): pick a surface, choose Solid, Linear, Radial or
Conic, and set the angle with the dial (drag, or arrow keys) or the slider. Click the stop bar to add a stop,
drag stops to move them, and set each stop's color and position. **Remove stop** keeps at least two, and
**Add stop** allows up to eight. Every change shows on the app straight away. **Save** writes the gradient
into your own copy of the theme. A built-in theme is first duplicated to `my-<name>.json` and switched to,
and its other gradients and colors come along. **Cancel** drops the draft, and **Remove gradient** clears
the surface's gradient in your copy. The editor shows the same per-stop contrast warning as below while
you edit.

**Contrast:** text has to stay readable against *every* stop, not just the average. Appearance lists
any stop where the text on that surface falls below 4.5:1 (3:1 for rail icons), naming the surface,
the stop, the text color and the ratio. Translucent stops are measured over the canvas color.

**Motion:** gradients don't move unless you turn on **Animate background** in Appearance. Even then
only the canvas drifts, slowly, and it stops while reduced motion is on (the app's setting or the OS's).
Static gradients don't affect scrolling: a scroll test on Settings measured the same frame times with
and without four gradient surfaces.

## Fonts

Four roles: `ui` (menus, buttons, sidebar, everything by default), `heading` (all headings),
`reading` (chat messages) and `code` (code blocks, inline code, terminal, diffs, the file editor).
Each role takes:

| Key | Range | Effect |
|---|---|---|
| `family` | up to 4 plain font names | First installed one wins; then the system UI font (or the system monospace font for `code`), then a generic family, so a missing font never shows boxes |
| `size` | 8–32 px | `ui`: scales the whole interface (13 = default). `heading`: scales every heading (20 = default). `reading`: the chat text size in px. `code`: scales code text (12 = default) |
| `weight` | 100–900 | Font weight for the role |
| `lineHeight` | 1–2.5 | Line height for the role |
| `letterSpacing` | −0.1 to 0.3 em | Tracking for the role |

```json
"fonts": {
  "reading": { "family": "Literata, Georgia", "size": 15, "lineHeight": 1.65 },
  "code": { "family": "JetBrains Mono, Fira Code", "size": 13 }
}
```

### Choosing fonts in Appearance

Settings → Appearance → **Fonts** has one row per role. **Choose** opens a searchable list of
the fonts installed on this computer, each drawn in its own font. For **Code**, monospace fonts
come first and are marked, and choosing a font that isn't monospace shows a warning.
Size, weight, line height and spacing apply as you leave each field (or press Enter), with a live
preview line per role. Your choices are saved under `fonts` in `appearance.json` and override
the active theme's fonts property by property. **Reset** on a row goes back to the theme's
fonts.

The installed-font list comes from Chromium's Local Font Access API (`queryLocalFonts()`) on
Windows, macOS and Linux. If that isn't available, Linux falls back to fontconfig (`fc-list`).

### Your own font files

Put `.ttf`, `.otf`, `.woff2` or `.woff` files in `<userData>/fonts/` (**Open fonts folder**). Linux:
`~/.config/skai-desktop/fonts/`. Each file becomes a family named after the file
(`Literata-Regular.ttf` → "Literata Regular") and shows up first in the picker. Skai checks each
file before using it: up to 32 files, 10 MB each and 40 MB in total, regular files only (no links),
and the file must start with a real font signature. It then loads the bytes with the browser's
`FontFace` API. Loading from bytes works the same way on every platform and every Linux display
server (X11 and Wayland alike), because no file paths or URLs are involved. A file that fails any
check, or that the browser can't parse, is listed under the problems and skipped; it never breaks
the UI. The folder is watched, so new files appear straight away.

Skai doesn't bundle extra fonts. Use the fonts already on your computer or put your own in
this folder.

## What is rejected, and why

Theme files are treated as untrusted. Skai never copies text from a theme file into CSS: it keeps
only values that match the shapes above and builds the CSS itself. So a theme can't load anything
from the internet or run code. `url()`, `@import`, `var()`, `color-mix()`, `expression()`, color
keywords other than `transparent`, and quotes or semicolons in font names are all rejected.
Files over 256 KB are rejected too. A bad key is skipped, and a bad file is ignored while
the last good theme stays in use. Each problem is reported with the file, the key and what's wrong.
