# Acceptance - Automated WebGL smoke

**Date:** 2026-12-18
**Command:** `npm run smoke:webgl` (needs a built `dist/`; CI runs it after `npm run build`)

## Three verification levels (never conflate them)

| Level | Command | Proves | Does not prove |
| --- | --- | --- | --- |
| 1. HTML / chunk | `npm run smoke:software` | dist HTML, preloads, player chunk, lensflare level shape | any JavaScript executes, any WebGL |
| 2. Software WebGL | `npm run smoke:webgl` | the editor and player boot, render non-empty frames, Play/Stop, previews, camera, disposal in a real Chromium with **SwiftShader** | hardware GPU behaviour, frame rate, driver quirks |
| 3. Physical GPU | `public/dev/browserSmokeAcceptance.js` (manual, real browser, `npm run dev`) | hardware WebGL Play/Stop, player lensflare | automation / CI |

The report (`test-results/webgl-smoke/report.json`) records the renderer string and sets `hardwareGpuVerified` only from it. `--gpu` runs with the browser's default GL; if that is not software, the report says so.

## Steps

`webgl-capability` (fatal: WebGL2 context must be creatable, never skipped), `editor-boot-and-level-render` (fatal), `multi-viewport-switching`, `level-camera-movement-persists`, `editor-play-stop-cycles`, `characters-preview-init-and-camera`, `animation-preview-init-and-camera`, `workspace-switch-disposal`, `asset-editor-previews` (Sky Works waits for the owned-map sky scene canvas, then the look preview after Done editing), `standalone-player-startup-dev`, `standalone-player-startup-dist`.

Any first-party console error, uncaught exception or HTTP 4xx/5xx during a step fails it. Ignored: SwiftShader's "GPU stall due to ReadPixels" and `[vite]` messages. Each step and the whole run have bounded timeouts. A failure writes `report.json`, `console.json`, `vite.log` and screenshots to `test-results/webgl-smoke/` (git-ignored; CI uploads it).

## Options

`--url <base>` use a running dev server; `--require-dist` fail (not skip) when `dist/` is missing; `--gpu`; `--browser-path`; `--budget-ms`; `--level` (default `test-room`). `CHROME_PATH` also selects the browser. Needs Node 22+ (global `WebSocket`), no npm dependency.

## Diagnostics hooks (read-only)

`window.__bloodboundViewport`, `window.__bbPlayer`, and `window.__bbPreviewRigs` (live preview camera rigs; removed on `dispose()`).

## Defects found on first run

1. Production editor and player crashed at load (chunk cycle from `maxSize` on the `shared` group). Fixed, see `ACCEPTANCE_BUNDLE_SPLIT.md`.
2. Invalid SVG path in `IconGizmoLocal` (console error).
3. Favicon 404 on `index.html`, `player.html`, `play-window.html`.
4. `browserSmokeAcceptance.js` reported Play/Stop as `skipped` because the API it looked for never existed.

## Result (2026-12-29, local, Chrome 159, SwiftShader)

11/11 steps pass twice in about 130 s. **2027-01-01:** the two player steps each run in a fresh browser after the editor browser is closed. Sharing one browser, the second player page had stalled for 48–65 s (main thread blocked, not network); the run passed 11/11 in 95 s afterwards. Why the editor tab stays busy after the preview steps is not known. `hardwareGpuVerified=false`. `asset-editor-previews` waits for the Sky Works owned-map sky scene canvas, then the look preview.
