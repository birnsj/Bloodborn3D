# Acceptance — Play window aspect / resolution

**Date:** 2026-11-30

## What shipped

- Level toolbar **Play ▾** menu picks Play presentation: **In Editor · Full**, **This monitor** (native panel via `screen × devicePixelRatio`, e.g. 2560×1600 — not DPI CSS like 1707×1019), fixed sizes (including **2560×1600**), or **Custom…**.
- Fixed sizes open a **separate browser window** (`play-window.html`) at that resolution (a 1080 preset stays ~1080 tall on a 1600 display — not stretched to fill the monitor).
- Selection is stored in editor settings and remembered across sessions.
- Editor shows a “Playing in a separate window” badge; **Stop** or closing the popup returns to edit.

## Manual checks

1. Allow pop-ups for the site. Play ▾ → **16:9 · 1920×1080** on a 1600-tall monitor → Play. Confirm a **1080-tall window** (not a 1600-tall full-monitor shell).
2. **This monitor** → toolbar shows native panel size (e.g. `2560×1600` on a 1600-tall display at 150% DPI — not `1707×1019`).
3. Editor viewport stays editable-looking with “Play · Window” chrome; Stop closes the popup.
4. Close the popup with the window X — editor returns to edit.
5. **Custom…** 900×500 → Play opens that size.
6. **In Editor · Full** → Play still runs inside the viewport (no popup), filling the viewport.

## Build note

`play-window.html` is a Vite multi-page input (with `index.html` and `player.html`). A production `npm run build` must emit `dist/play-window.html` or Play ▾ fixed sizes 404 outside `vite` serve.

## Automated

- `playWindowPresets.test.js`, `playWindowLayout.test.js`, `externalPlayWindow.test.js`, `editorSettingsPrefs.test.js`, `hoverHelp.test.js`.
