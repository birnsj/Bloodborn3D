# Acceptance — OpenArt video + shot modes (AI Assets)

**Status:** Implemented (2026-12-04). Manual CLI verify required for paid video generate.

## Goal

Surface unused OpenArt catalog modes in AI Assets Generation Settings, fully wire **text2video** / **image2video** through `openart generate video`, and import finished clips to Content Browser **`Videos/`**.

## Done when

- [x] Mode dropdown lists catalog modes including text2video, image2video, element2video, preview-shot-plan, generate-shot-video (when models expose them).
- [x] Model list filters to models supporting the selected mode.
- [x] `generate video` argv + session estimate → approve → async submit for text2video / image2video; image2video requires reference staging path.
- [x] Element / shot-plan modes: Estimate via `model cost`; Generate blocked with `MODE_NOT_CLI_SUBMITTABLE` (CLI 0.1.1 cannot select those modes).
- [x] Result Preview plays video; **Import to Videos** registers `ASSET_KINDS.video` under `Videos/`.
- [x] Unit tests for video argv, non-submittable gate, Videos folder mapping, UI wiring.
- [ ] **Manual:** text2video → preview → Import to Videos; image2video once; element/shot Estimate + Generate disabled message.

## Aspect ratios and resolutions per video model (checked 2026-12-06)

The CLI schema (`openart model form <model> text2video --json`) sets each video model's own list; they differ from image models and from each other. Examples: Kling v3 `16:9, 9:16, 1:1` with resolution `std, pro, 4k`; Gemini Omni `16:9, 9:16`; Seedance 2.0 adds `21:9, 4:3, 3:4, adaptive, auto`; Flux 3 Video adds `2:1` and `auto`.

- Fixed: switching Mode between image and video kept the old aspect ratio/resolution/duration (e.g. image `3:4` or `1:1` reached a video request). Those fields now start from the new model's defaults, and any carried-over value the new schema no longer lists falls back to its default (`openArtFormCarryOver.test.js`).
- Fixed: the size shown under the preview for a video (e.g. `16:9 · 720p`) was a 1024-px image fallback (1024×576). Video resolutions are now sized by their short side: 720p at 16:9 is 1280×720, 1080p is 1920×1080 (`generationFrame.test.js`).
- Fixed: schemas that are `oneOf` (Kling v3, Kling 4 Omni) are flattened (`openArtFormSchema.js`, first variant wins), so those models now show their aspect/resolution/duration fields with the model's own defaults (Kling v3: `16:9`, `std`).
- Fixed: the aspect/resolution checks for video no longer use our fixed lists (which rejected `auto`, `adaptive`, `2:1`, `std`, `pro`, `480P`, ...). Every video estimate checks the chosen values against that model's own `model form` schema before the dry-run or any paid call (`createEstimate`); a value the model does not list is refused with its offered list. A field the model does not declare (Gemini has no resolution) is not sent. The CLI argument check for video is only a safe-token check. Image modes keep their fixed lists.
- Fixed: a named video tier with no pixel size (`std`, `pro`, `hd`) is shown as the aspect shape and tier, not an invented pixel size. The image size table is no longer used for video (a video `4K` is not 5504×3072).
- Verified live (dry-run only, no spend): Kling v3 `16:9` + `std` is accepted; Kling v3 `720p` is refused with `std, pro, 4k`; Gemini Omni sends no resolution; Veo 3.1 accepts `auto`.
- Not verified: a real paid Kling/Veo generation with these values. Dry-run confirms the CLI accepts the arguments; the output has not been checked.

## Local video edit tools (added 2026-12-06)

**Approved scope:** all six edits, in the AI Assets Result Preview for OpenArt video results, run by a local ffmpeg on the dev machine. The OpenArt CLI (0.1.1) has no editing commands, so none of this goes through it, and none of it spends OpenArt credits.

The Result Preview follows the **Mode** (task), not whether a result exists: choosing a video Mode immediately shows the video layout (Import to Videos, no Texture/Material/Project Art buttons, the edit strip in place of thumbnails, controls disabled until a clip is generated); an image Mode shows the image layout. A staged result of the other kind is not shown (and not discarded) until the Mode is switched back.

In the video layout the results strip (where image results show thumbnails) shows:

| Row | Does |
| --- | --- |
| Trim | Set In / Set Out at the preview's playhead, Reset, Fade in / out (ms, 0–3000), **Apply Trim** (picture and sound fade together) |
| Speed | 0.25×–4×, audio keeps its pitch, frame rate is held |
| Audio | **Remove Audio**, or **Replace Audio** with a `Sounds/` asset (the video keeps its length: shorter sound is padded with silence, longer is cut) |
| Join | Another `Videos/` clip, after or before this one; the other clip is scaled to this clip's size and frame rate; audio is kept only when both clips have it |
| Frame | **Playhead → Reference** / **Last Frame → Reference**: saves a PNG as the image reference and switches Text to video to Image to video (a normal paid generate afterwards: estimate and approve first) |
| Footer | Clip length, size, fps, audio, edit count; **Revert to Original** |

How it works:
- Dev only: `/api/videotools` (`vite-plugins/videoToolsApi.js`, localhost-only like the other dev APIs) → `src/dev/video/` (`ffmpegArgs.js` pure argv + validation, `ffmpegRunner.js` finds/spawns ffmpeg with `shell: false`, `videoEditSession.js` staging edits). `FFMPEG_PATH` / `FFPROBE_PATH` override detection; otherwise PATH and the usual winget/scoop/chocolatey locations are searched.
- Without ffmpeg the strip shows an install message ("Check again" re-detects) and every edit control stays disabled; generate/import are unaffected.
- Each edit writes `<stagingId>.e<N>.mp4` next to the paid original and repoints the staging meta; only the original and the current edit stay on disk. **Revert** restores the original. **Import to Videos** imports whatever is currently staged.
- Output is re-encoded H.264 + yuv420p + AAC (`-movflags +faststart`); Remove Audio and Replace Audio copy the picture untouched.
- The OpenArt `staging-file` route now answers HTTP Range requests, which the preview needs to seek (Set In / Out depend on it).
- Not part of the standalone player: these are authoring tools; the finished file is an ordinary mp4.

Done when:
- [x] Every op builds a validated argv; bad regions, fades, speeds, ids and assets are rejected before ffmpeg runs (unit tests, `videoEditTools.test.js`).
- [x] Edit / chain / revert / failure cleanup on a staging clip (fake-runner tests).
- [x] Real ffmpeg 9.1: trim + fades (2 s from 4 s), speed 2× and 0.5× (24 fps held), mute, replace audio (length kept), join with and without audio (640×360 normalized), playhead and last-frame PNG, revert (checked with ffprobe).
- [x] Browser (second dev server with ffmpeg): seek, Set In / Out, Apply Trim (6 s → 3 s), Apply Speed, Remove Audio, Last Frame → image reference + mode switch, Revert; and the no-ffmpeg install message with disabled controls on the normal server.
- [x] **Edit Video from the Content Browser (2026-12-06):** video assets show a video-camera icon; right-click → **Edit Video** copies the clip into staging and opens AI Assets → OpenArt with the video layout and edit strip (a video Mode is chosen if the current one is an image Mode). The project asset is never changed; Import to Videos saves a new asset named `<name> (edited)`. Works signed out (local edits only). Unit tests: `videoAssetEdit.test.js`.
- [ ] **Manual:** right-click a real `Videos/` tile → Edit Video → trim → Import to Videos, and confirm the original tile is unchanged.
- [ ] **Manual:** a real OpenArt video: trim + fades, then Import to Videos (the imported asset is the edited clip); Join and Replace Audio with real `Videos/` / `Sounds/` assets; Last Frame → Reference → Image to video estimate.

## Out of scope

Inventing CLI flags for element2video / shot-plan; in-level video actors; re-encoding settings UI; ffmpeg as an npm dependency or a bundled binary.
