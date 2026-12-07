# Acceptance: Edit Image (right-click)

Designer-requested 2026-12-06: a right-click **Edit Image** on images, with free local tools (like the video
edit strip), offered on textures, Project Art images and OpenArt image results.

## What it is

- A dialog (`src/editor/imageEdit/ImageEditDialog.jsx`, mounted once in `EditorShell`) with a preview and
  these tools: rotate left/right, flip horizontal/vertical, crop (draggable box, free or locked to
  1:1 / 4:3 / 3:2 / 16:9 / 2:1 / 3:4 / 2:3 / 9:16), resize (keeps proportions by default), brightness,
  contrast and saturation (-100..100; double-click a slider label to reset).
- **Browser only for textures and Project Art.** It draws on a canvas. Save as New Texture and Save to
  Project Art make no server call, need no ffmpeg, spend no OpenArt credit and add no dependency. (The video
  tools need ffmpeg; this does not.) The exception is **Apply to Result** on an OpenArt result, which stores
  the picture through the localhost-only `/api/imagetools` (see the strip below).
- An edit is a small **recipe** applied to the untouched source: flip, rotate, crop, resize, adjust
  (`imageEditRecipe.js`, pure). Rotating or flipping clears the crop and size, because they were set against
  the old orientation.
- For textures and Project Art images the original is **never** modified or replaced. Saving always makes
  a new copy (an OpenArt result is the one exception: its staged picture is replaced and the original kept
  for Revert to Original):
  - **Save as New Texture**: a new Content Browser texture named `<name> (edited)`, tag `edited`, in the
    source texture's folder when it came from one.
  - **Save to Project Art**: a new library image `<name> (edited)`, tag `edited`, next to the original when it
    came from Project Art (otherwise the import folder).
  - Re-editing counts up: `(edited)`, `(edited 2)`, ... JPEG stays JPEG (quality 0.95); everything else
    is saved as lossless PNG.

## Where it appears

| Place | How |
| --- | --- |
| Content Browser / Asset Viewer | right-click a texture -> **Edit Image** (disabled for `.ktx2`, `.hdr`, `.exr`) |
| Project Art library (grid, preview pane, references tray) | right-click an image -> **Edit Image** (`buildImageMenuItems`) |
| AI Assets -> OpenArt result | an **edit strip appears automatically** under the preview (see below); right-click the result -> **Edit Image** opens the full dialog (image results only) |

## OpenArt image result: the automatic edit strip

Designer-requested 2026-12-06 ("it should come up automatically", "keep them consistent" with the video
tools). For an image result, `OpenArtImageTools` shows in the results strip under the preview, the same
place and style as the video strip (`OpenArtVideoTools`). It sits below the Results thumbnail row (which is
kept). It is disabled until there is a result.

- Rows: **Orient** (Rotate Left / Right, Flip H / V), **Crop** (shape + **Crop to Shape**, centred; **Edit…**
  opens the full dialog for a hand-placed box), **Size** (width x height, Keep proportions, **Apply Size**),
  **Adjust** (brightness / contrast / saturation, **Apply Adjust**), and a footer with the size, edit count and
  **Revert to Original**.
- Like the video edits, an edit **replaces the staged picture**: the editor draws it on a canvas and
  `/api/imagetools` (localhost-only, `vite-plugins/imageToolsApi.js`) stores it as
  `<stagingId>.e<N>.<ext>` and points the staging meta at it (`originalFileName`, `editVersion`, `edits[]`).
  The paid original stays on disk, so **Revert to Original** restores it. Import Texture, Create Material,
  Save to Project Art and Send to Meshy all use whatever is currently staged.
- Free and local: no ffmpeg, no OpenArt call, no credits. Only the last edited copy is kept on disk.
- In the full dialog opened from the strip (or the right-click item), **Apply to Result** puts the edit back
  on the staged result. It refuses if a newer result replaced the one the window was opened on.
- GIF results are saved as PNG once edited (the first frame); JPEG stays JPEG.

### Upscale row (designer-requested 2026-12-06: "generative AI scale", both options, in this strip)

- **2× AI (free)** / **4× AI (free)**: a real AI upscale with the local **Real-ESRGAN**
  (`realesrgan-ncnn-vulkan`, model `realesrgan-x4plus`), run on this machine's GPU through Vulkan by
  `src/dev/image/upscaleRunner.js` (no shell, 10-minute timeout). It keeps the picture and adds detail.
  The result is a PNG and counts as an edit, so Revert to Original undoes it. It is disabled when the
  program is missing (with **Check again**), or when the result would be over 16384 px on a side. GIF
  results must be edited once first, because the upscaler reads PNG, JPEG and WebP only.
- **Re-render with OpenArt…** with a size (2K / 4K / 8K): **paid, and it never submits by itself.** It
  uploads the current result as the reference, switches Mode to Image to image, and fills in the prompt:
  "reproduce exactly, only add fine detail". It sets the model's matching size; when the model has no such
  size it uses the largest and says so. An **Aspect** dropdown next to the size (added 2026-12-06 at the
  designer's request) offers **Match picture** (the default, labelled with the picture's ratio, for example
  "Match picture (2:1)") plus every ratio the selected model lists. Match picture picks the listed ratio
  closest to the picture and says so when it is not exact. A chosen ratio is used as is, with a note that the
  model will reframe the picture when the shape differs. A ratio the model does not offer falls back to the
  closest, with a note. It also sets one picture per run and turns automatic prompt rewriting
  off. You then press **Estimate** and **Generate…** (the existing spend gate). The model redraws the
  picture, so small details can change. It replaces the prompt in Generation Settings.

**Install (done on this machine 2026-12-06):** the official Windows build
`realesrgan-ncnn-vulkan-20220424-windows.zip` from the Real-ESRGAN v0.2.5.0 GitHub release, unzipped to
`%LOCALAPPDATA%\Programs\realesrgan-ncnn-vulkan\` (the exe needs its `models` folder beside it). The user
environment variable `REALESRGAN_PATH` points at the exe. The dev server also looks in that folder and on
PATH. It is not an npm dependency and nothing is added to the repo.

## Limits

- Output edges are capped at 16384 px (browser canvas limit); the dialog says so and disables saving.
- The new texture gets default texture settings (sampling, tiling); it does not inherit the source's.
- Normal / roughness style maps can be edited but the saved texture is not re-tagged as data.
- Skybox, Lensflare and Meshy images are not offered yet.

## Verified automatically

`src/tests/imageEdit.test.js`: recipe maths (orientation, crop, resize, flips after a turn, limits),
brightness / contrast / saturation byte maths, crop-box geometry (move, corner drag, aspect lock, clamping),
naming and formats, launch helpers and menu items, help ids all exist, menu wiring, and that the texture and
Project Art saves only import new files (never replace or delete). Apply to Result is the separate,
OpenArt-only path covered by `openArtImageEdit.test.js`.

## Verified in the browser (2026-12-06)

Right-click a texture -> Edit Image; rotate right, flip, reset; brightness and saturation change the pixels as
expected; Crop with a 2:1 lock, corner drag keeps the shape, box move; resize 256 wide gives 256x128;
Save as New Texture wrote a 256x128 PNG named `Verify Checker (edited)` tagged `edited` and left the
original untouched; Save to Project Art wrote the new library image; the Project Art right-click item opens a
real 1024x1024 image; Escape closes the dialog. The test files were removed afterwards.

`src/tests/openArtImageEdit.test.js`: the strip's recipes (and the refusals with readable reasons), the staging
files (new edited copy, original kept, a second edit replaces the first copy, revert, bad ids / ops / files /
videos refused), the localhost-only plugin, help ids, and Apply to Result.

## Verified in the browser, OpenArt strip (2026-12-06)

With a local test image staged (no generation, no credits): the strip shows automatically in Text to image and
is disabled with no result; Rotate Right turned 400x200 into 200x400 and wrote `.e1.png`; Crop to Shape 1:1
gave 200x200; typing a width of 100 filled in the height; Apply Size gave 100x100; Apply Adjust and Flip H ran;
sampled pixels matched the expected colours after the chain; only the original and the latest edited file were
left on disk; the **Edit…** dialog showed Apply to Result (disabled until a change), applied a rotation and
closed; **Revert to Original** restored the original file, edit count 0.

Upscale, same session: the status call found the program. **2×** turned a 256x128 test image into 512x256
(about 3 s) and recorded `upscale {scale: 2}`. **4×** turned 512x256 into 2048x1024 (about 3 s).
**Re-render with OpenArt…** at 8K on Nano Banana 2 did the following without spending anything: it switched
to Image to image, uploaded the result as the reference, filled the prompt, and set resolution 4K with the
"no 8K" note, plus aspect 16:9, imageCount 1 and autoEnhancePrompt off. No estimate or job was created. The
controls, the test files and the reference upload were put back or removed afterwards. Aspect choice: on a
512x256 result the dropdown listed "Match picture (2:1)" plus Nano Banana 2's ten ratios. Choosing 9:16 set
`aspectRatio` 9:16 and resolution 4K, and showed the reframe note. No estimate or job was created, and the
controls and files were restored and removed.

`src/tests/openArtImageUpscale.test.js`: the upscaler argv, a missing program reported without throwing,
upscale through a fake runner (a new PNG, the latest edit used as input, a failure leaves everything as it
was, other scales / GIF / the upscale op on the upload route refused), size and aspect matching with notes,
and a check that the re-render never calls Estimate or Generate.

## Not verified (manual)

- A real paid re-render (Estimate → Generate…) and how close the output stays to the input.
- Upscaling a large result (2K+ to 4×) for time and file size; a 4096 px picture is the largest allowed at 4×.
- In a short Result Preview (one-column layout) the strip is clipped, the same as the video strip. Drag the
  strip handle up to see it.
- The right-click **Edit Image** item on a real generated result (same code path as **Edit…**, which was verified).
- Import Texture / Create Material from an edited result (they read the staged file; covered by the staging
  tests, not run through the UI).
- Very large images (8k+) for responsiveness.
- The 4× upscale size limit is checked in the strip (the input must be 4096 px or less on its longest side);
  the server does not repeat that check.
- Editing a Google Drive image (read-only library) and saving it.

## Bug found while testing, fixed

`AssetBrowserContext.jsx` still called `setSelectedAssetId` (the selection became `selectedAssetIds` in commit `90a29ca`)
in nine create / import / duplicate paths, so they threw "setSelectedAssetId is not defined" after the asset had already
been saved. They now call `selectAsset`, and `assetBrowserSelection.test.js` fails if the old name returns. Edit Image
still passes `select: false` on purpose, so the Content Browser keeps whatever the user had selected.
