# Acceptance — ElevenLabs Sound Generation (AI Assets)

**Status:** Implemented (2026-12-04). Manual CLI verify required on a machine with the ElevenLabs CLI installed and signed in.

## Goal

Add **Sound Generation → ElevenLabs** to the AI Assets workspace, driven by the official `elevenlabs` CLI (browser login; no npm SDK; no API key in the editor). Speech, Music, Sound Effects, Dialogue, Speech-to-Speech, and Audio Isolation generate into staging; Import copies MP3/WAV into Content Browser **`Project Content/Sounds`** (`audio` kind). Estimate → explicit approve → one paid submit. STS / Isolation take source audio from local Import into `.elevenlabs-staging/` or from an existing Sounds/ asset (copied into staging).

**Result Preview (right pane):** richer play bar (volume / loop / waveform / in-out), local free trim+fade into staging WAV, and paid **Transcribe** / **Forced Align** tools on the current staging clip. Since 2026-12-06 the column is grouped into **Preview**, **Trim**, **Transcript & Align**, and **Import** panels (`ElevenLabsPanel.jsx`); the panels carry no hover help, and the controls inside keep theirs.

## Done when

- [x] Provider catalog includes category `sound` / provider `elevenlabs` (`available`).
- [x] AI Assets nav + Generation Settings + Results wire ElevenLabs controls (Speech / Music / SFX / Dialogue / STS / Isolation) with Meshy/OpenArt chrome and mode options (model, format, voice settings, dialogue lines, source pickers, instrumental/loop/influence).
- [x] Localhost-only `/api/elevenlabs` Vite middleware: status, login, voices, estimate, generate, staging-file, upload-source, stage-from-asset, replace-staging, tool-estimate, tool-run, import-audio.
- [x] Session binds argv at estimate; generate requires `confirmSpend: true`; no auto-retry; STS/Isolation reject estimate without staged source.
- [x] Result Preview: waveform + Set In/Out + Apply Trim (client WAV) + fade; Transcribe / Align with estimate → approve; transcript + word timings.
- [x] Control-level hover help for Result Preview tools; Encyclopedia term for ElevenLabs Sound Generation.
- [x] Proxy credit figures shown with honesty note (verify against ElevenLabs billing).
- [x] Optional numbers (Duration, Prompt influence, Stability, Similarity, Style, Speed, Seed) are drag-or-type scrub fields that can stay unset (nothing is sent), each with control-level hover help (2026-12-07; see `ACCEPTANCE_IMAGE_EDIT.md`, "Help and the ElevenLabs optional settings").
- [x] `ASSET_KINDS.audio` → folder `Project Content/Sounds`; import from staging; Asset Viewer can play audio.
- [x] Unit tests: argv builders (incl. dialogue/STS/isolation/STT/align), trim validation, spend gate, source required, localhost gate source, mode catalog, Results tool wiring.
- [x] **2026-12-27:** Music compose sends `--json` with `prompt` (and optional length, model, instrumental). CLI 1.17 local validation of `--prompt` is reported as `INVALID_ARGV`. Music Seed is not sent.
- [x] **Manual (2026-12-04):** Installed `@elevenlabs/cli` → `elevenlabs auth login` → Estimate → Generate → Import → preview in Results (`Connected`, audio player ~3s). Fixed Windows npm-shim `spawn EINVAL` by preferring `bin/cli.js` via Node (same pattern as Meshy).
- [x] **Manual (modes expand, 2026-12-04):** Dialogue / STS / Isolation PASS (see prior note).
- [ ] **Manual (Result tools):** Generate → waveform play → Set In/Out → Apply Trim → Import; Transcribe once; Align once with transcript.

## Out of scope

Dialogue workspace binding, in-level spatial audio, voice cloning UI, Agents, dubbing, Studio UI/API embed, `@elevenlabs` npm SDK, Asset Viewer clip editor.

## Manual verify

1. Install the official ElevenLabs CLI (see ElevenLabs docs / scoop / npx).
2. Run `elevenlabs auth login` (or Sign in from Generation Settings).
3. AI Assets → Sound Generation → ElevenLabs → Speech: enter text → Estimate → approve Generate.
4. Preview in Results; Import to Sounds; confirm tile under Project Content/Sounds and play in Asset Viewer.
5. Spot-check Music and Sound Effects modes with a short prompt.
6. **Dialogue:** add 2+ lines with different voices → Estimate → Generate → Import.
7. **Speech-to-Speech:** Import a short clip (or From Sounds…) → pick target voice → Estimate → Generate → Import.
8. **Audio Isolation:** same source path → Estimate → Generate → Import; confirm vocals/speech are clearer (source ≥ ~4.6s).
9. **Result tools:** after generate, use waveform / volume / loop; Set In/Out → Apply Trim (optional fades) → hear trimmed staging → Import; Transcribe… → Align… with filled text → see timings.
