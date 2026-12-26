# Acceptance — AI / Asset Pipeline Hardening

**Baseline:** `08e15fd` audit findings.  
**Scope:** Corrective pass only (OpenArt spend safety, asset/concept persistence, job recovery, API validation, level transform validation). No Meshy/ComfyUI, no rendering/physics changes.

## Confirmed findings → corrections

| Finding | Status | Correction |
| --- | --- | --- |
| Concurrent approve on same estimate | Confirmed | Synchronous `reservation='reserved'` before `_submit`; second call → `SPEND_RESERVED` |
| Spend only after await (race) | Confirmed | Reservation precedes paid call |
| Ambiguous submit vs confirmed failure | Confirmed | Provider/timeout/`NO_GENERATION_ID` → `reservation='ambiguous'` + block resubmit; preflight codes release reservation |
| Estimated params vs CLI submit | Confirmed | CLI 0.1.x generate accepts prompt/model/image/async only; aspect/resolution/formValues listed in `UNSUPPORTED_GENERATE_CLI_PARAMS` and returned on estimate/generate |
| Asset registry non-atomic write | Confirmed | `atomicWriteJson` (temp + rename) |
| Registry RMW races | Confirmed | `createAsyncMutex` / `mutateRegistry` |
| Concept library RMW races | Confirmed (write was already atomic) | Middleware serializes all `/api/concept-library` requests through one mutex |
| Failed import orphans | Confirmed | Texture/mesh import rolls back files if registry mutation fails; magic-byte reject before register |
| Job recovery after restart | Confirmed missing | Persist jobs under `.openart-staging/jobs/`; `recoverJobsFromDisk` / `recoverExistingGeneration` (no paid generate) |
| Upload size / magic / path / localhost | Confirmed weak | `fsSafety` limits + magic detection; OpenArt API rejects non-localhost Host |
| Transform `Number(null/''/true)` | Confirmed | `coerceFiniteNumber` rejects those; keeps non-empty numeric strings for legacy |

## Rejected / deferred

| Item | Reason |
| --- | --- |
| Invent CLI flags for aspect/resolution on generate | Unsupported by OpenArt CLI 0.1.x — explicitly disabled/documented instead |
| Database / new persistence dependency | Out of scope; temp+rename + JSON files only |
| Meshy / ComfyUI | Explicitly excluded from this pass |
| Broad EditorContext / SceneView refactors | Out of scope |

## Manual acceptance

1. `npm test` — includes `pipelineHardening.test.js` + OpenArt suite.
2. `npm run lint` and `npm run build`.
3. Dev server only: every `/api/*` dev API returns 403 if Host is not localhost, if `Origin` is not loopback, or if `Sec-Fetch-Site` is `cross-site` (2026-11-29: extended from OpenArt-only to all 11 APIs; `assetFileApi`, `projectArtApi` and `conceptLibraryApi` had no guard before). Manual spot check: from another site's console, `fetch('http://localhost:5173/api/assets', { method: 'POST', mode: 'no-cors', body: '{}' })` must be rejected (403).
4. Do **not** run paid OpenArt generate as part of this acceptance (mocks cover spend gates).
5. Confirm credentials are not committed. Only `.openart-staging/jobs/` is gitignored; staging images and sidecar JSON are tracked on purpose (see `.gitignore`).

## Files (primary)

- `src/dev/openart/openArtSession.js`, `openArtCli.js`
- `vite-plugins/fsSafety.js`, `assetFileApi.js`, `conceptLibraryApi.js`, `openArtApi.js`
- `src/serialization/LevelDeserializer.js`
- `src/tests/pipelineHardening.test.js`, `src/tests/openArtCli.test.js`
- `docs/TECHNICAL_STATUS.md`, this file

## Dev server secret files and OAuth pages (2026-12-22)

Two holes, both present whenever `npm run dev` was running:

| Finding | Correction |
| --- | --- |
| The dev server served token and key files from the project root (`.google-drive-*`, `.tripo-mcp/`, `.editor-local/`) | `server.fs.deny` uses `vite-plugins/devServerFsDeny.js`, which also repeats Vite's defaults because setting the option replaces them |
| The Tripo Studio OAuth callback put the `error` query value into HTML unescaped, on the editor's own origin | All OAuth pages go through `src/dev/oauthPages.js`: escaped text, safe inline JSON, `default-src 'none'` with a per-page script nonce |

Automated: `src/tests/devServerSecurity.test.js`.

Manual check with the dev server running:

1. Open `http://localhost:5173/.editor-local/openai.json` (or any file above that exists): **403**.
2. Open `http://localhost:5173/api/tripo-mcp?action=oauth-callback&error=<b>x</b>`: the page shows the text `<b>x</b>`, not a bold x.
3. A real Tripo Studio **Log in…** and Google Drive **Connect** still finish and report back to the editor (not covered by the automated run, which fakes the code exchange).

A new feature that stores a key or token must add its file to the deny list.

## Unsaved work (2026-12-22)

- [ ] With the dev server stopped, tick a checklist task: the status bar shows **Not saved to disk: checklist** and **Retry now**.
- [ ] Reload after the server returns: the tick is still there and the file on disk has it.
- [ ] With an unsaved material, canvas, video timeline or character map, closing the tab asks first.
- [ ] Closing a dirty Materials, Textures, Visual FX, Sky Works, Light Works, Image Works, Avatars, Movie Works, or Whiteboard editor asks Save / Don't Save / Cancel (Image Works asks to discard). Don't Save closes without writing the asset.
- [ ] With nothing unsaved, closing the tab does not ask.
- [ ] A failed Tripo CLI generation leaves `.tripo-staging/jobs/<id>.json` with the error and any output files.
- [ ] A rigged Tripo Studio model appears in the Character mesh choices after import.

Automated: `src/tests/diskSaveQueue.test.js`, `src/tests/tripoSpend.test.js`, `src/tests/tripoMeshImport.test.js`.
Checked in a browser on 2026-12-22 (writes forced to fail): the notice, the close warning and recovery on **Retry now**.
No paid Tripo call was made.
