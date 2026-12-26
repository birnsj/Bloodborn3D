# Acceptance: Edit Image (right-click)

Designer-requested 2026-12-06: a right-click **Edit Image** on images, with free local tools (like the video
edit strip), offered on textures, Project Art images and OpenArt image results.

## What it is

- A dialog / dock panel (`src/editor/imageEdit/ImageEditPanel.jsx`) with a preview and
  these tools: rotate left/right, flip horizontal/vertical, crop (draggable box, free or locked to
  1:1 / 4:3 / 3:2 / 16:9 / 2:1 / 3:4 / 2:3 / 9:16), resize (keeps proportions by default), brightness,
  contrast and saturation (-100..100; double-click the label to reset).
- **Prompt** section (2026-12-14): shows **Original prompt** when known (Project Art
  `originalGenerationPrompt` / provenance, texture `meta.originalGenerationPrompt`, or the OpenArt
  composed prompt when editing a result);
  **Reverse prompt** (2026-12-26) looks at the picture as it looks now (crop, size, and adjustments
  baked in) and fills an editable textarea. **Reverse with** chooses OpenAI or a local Ollama vision
  model. OpenArt CLI 0.1.1 has no image-to-prompt command, so OpenArt consumes the reverse prompt
  and does not write it. The Reverse prompt click is the spend confirm. Send to OpenArt (no crop),
  Send to Meshy, and Send to Tripo carry the reverse prompt, or the original prompt when Reverse is
  empty. A crop + Send to OpenArt still uses the Wall Texture region handoff.
- **Prompt memory (2026-12-14):** generation prompts stay on the asset that was made with them
  (Project Art item fields; Content Browser texture `meta` on OpenArt Import Texture / Create Material
  and on Image Editor Save copies). Deleting the asset drops that prompt with it. Named reusable
  Prompt DB rows in Project Art are separate and stay until you delete them.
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

## Select Region, grid snap and view controls (designer-requested 2026-12-06)

The same Edit Image dialog (so also the OpenArt strip's **Edit…** and every right-click **Edit Image**):

- **Select Region** (Crop section): drag anywhere on the picture to draw a box, like Select Region in Project
  Art. Releasing makes the box the crop and leaves the crop box on so it can be adjusted. It works on the
  whole picture, honours a locked **Shape**, and ignores a click without a drag. **Esc** leaves the tool first
  (the next Esc closes the window).
- **Coordinate readout** (2026-12-06, designer-requested): the drag box and the crop box show a small label
  `X 205  Y 154  ·  W 410  H 205` in picture pixels (top-left corner and size of the oriented picture, before
  resize). It uses the same rounding as the saved crop, so it matches the Size fields. The label stays the same
  size on screen at any zoom.
- **Grid & Snap**: **Show grid** draws a pixel grid over the preview; **Grid** picks the size (8, 16, 32,
  64, 128, 256 px; default 32); **Snap crop to grid** makes the crop box (move and corner drag) and Select
  Region snap to the grid lines and to the picture edge. A locked Shape snaps the width and the height
  follows, so the shape is never bent. Show grid and Snap start off. The grid is a guide only: it is not
  saved into the picture. Grid sizes are in picture pixels, not editor units.
- **View**: **Zoom** slider (25% to 1600% of real pixels), **Fit**, **100%** (one picture pixel per screen
  pixel), mouse wheel zooms about the pointer, dragging the background (or the middle button) pans. The
  preview is redrawn from a larger copy as you zoom in, so it stays sharp. The crop box's border and handles
  keep the same size on screen at any zoom. None of this changes the saved image.
- These settings last for the open dialog only; they are not saved between openings.
- Pure logic: `gridSnap.js`, `viewTransform.js`, and `regionFromDrag` in `cropGeometry.js`; tests in
  `src/tests/imageEditView.test.js`.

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

### Upscale section (designer-requested 2026-12-06: "move all the upscale controls out of the ai gen and into the image edit")

Both upscale options live in the **Upscale** section of the Edit Image window (after Adjust), so they work on
a texture, a Project Art image or an OpenArt result alike. The OpenArt strip has no upscale controls any more;
its **Edit…** button opens the window. The picture they act on is the picture as it looks in the window now
(crop, size and adjustments included).

- **Amount** dropdown (2× / 4×) plus **Upscale (AI, free)**: a real AI upscale with the local **Real-ESRGAN**
  (`realesrgan-ncnn-vulkan`, model `realesrgan-x4plus`), run on this machine's GPU through Vulkan by
  `src/dev/image/upscaleRunner.js` (no shell, 10-minute timeout). The window renders the current picture as
  a PNG, posts it to `/api/imagetools?action=upscale-picture` (localhost-only; nothing is stored on the
  server, the temporary files are removed) and gets the bigger PNG back. That bigger picture **replaces the
  picture being edited** and the crop / size / adjust settings start again on it, so you can keep editing and
  then use any save button. **Reset** goes back to the original picture. It is disabled when the program is
  missing (with **Check again**), or when the picture is over 4096 px on a side (the model always runs at
  4×, and that result may not pass 16384 px). The footer reports the sizes before and after. The model only
  works at its own 4×: asking it for 2× returns a 2×-sized file holding just the top-left corner of the 4×
  picture. So the server accepts 4× only, and the window makes **2×** by shrinking that 4× result by half
  (smooth resampling), which keeps the AI detail.
- **Upscale with OpenArt (paid)…** (labelled "Re-render with OpenArt…" before 2026-12-06) with a size (2K / 4K / 8K) and
  an **Aspect**: **paid, and it never submits by itself.** It
  uploads the current picture as the reference, switches Mode to Image to image, and fills in the prompt:
  "reproduce exactly, only add fine detail", then opens the OpenArt workspace and **closes the Edit Image
  window** (it connects to OpenArt first, which is free; if OpenArt is not signed in it says so and the window
  stays open). It sets the model's matching size; when the model has no such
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

## Image Editor window (designer-requested 2026-12-07: "make the image editor a dockable floating window with a button up on the top tab")

The editor used to be a modal dialog; it is now the **Image Editor** dock panel of the Level Editor, the same kind of window as Layers.

- **Top tab:** an **Image Editor** tab sits in the top workspace bar after Textures. It opens the window (or brings it forward). From another workspace it switches to the Level Editor first, as the Textures and Materials tabs do. With no picture the window shows "Nothing to edit yet…".
- Opens from the **Image Editor** tab in the top bar, Level → **Open Image Editor**, and right-click **Edit Image** (texture / Project Art / OpenArt).
- With **nothing selected**, opening the Image Editor loads Engine Content **Verify Checker** (`tex_verify_wall`). Save as New Texture still writes under Project Content (the sample does not seed Engine Content).
- **Opens as a floating window** by default (like Texture / Material). Edit → Settings → **Open floating windows already tabbed** on opens Texture, Material, and Image Editor as dock tabs beside the Viewport instead (Layers always floats). Sized large but not full-size (2026-12-19): about 70% of the dock, between 720 x 520 and 1400 x 960 layout units, with a clear margin around the window. Maximize still fills the host. If the dock is not laid out yet, the size comes from the browser window (the editor shell is drawn at its UI scale, so the window is that size on screen times the scale). It opens centered in the dock. The 360 x 240 size a double-click used to produce came from the dock's width at open time (2026-12-07, found in the browser). A second cause (designer report the same day): a window left open when leaving the Level Editor is restored from the saved layout squashed (dockview saves its on-screen size, which the UI scale shrinks), and opening only brought it forward. Opening now grows a floating Image Editor below 720 x 520 back to the opening size; a docked one, or one at least that size, is left where it is. Browser-checked: three rounds of Project Art double-click with the window already open all came back full size. Drag its tab to move the window and dock it on a tab strip or an edge; drag a docked tab off to float it again. Placement is saved with the dock layout.
- **Dragging (fixed 2026-12-07, reported as "i cant drag the image editor vertically"):** the title bar drags the window in every direction. Two causes: (1) the window was taller than the dock, and dockview keeps a floating window inside the dock, so it had no room to move. The height is now at most the dock height less 96 layout units (never below 520), and a window saved too tall is fitted again on restore and on open. (2) dockview sizes its floating-window container from on-screen pixels, but the UI scale shrinks the shell, so the container was about 85% of the dock and any window bigger than that could not move in either direction. `src/styles/editor.css` now fills the container to the dock (`.dv-floating-overlay-host`). **2026-12-19:** the same screen-pixel measurements also rewrote every open float's position on each dock layout, so at 85% opening a new window slid the others toward the top-left. Float host and window measurements now report layout pixels whenever no drag or resize is in progress (`floatingUiScale.js`).
- **Every way into Edit Image opens it:** right-click Edit Image, a click on a texture in the Asset Viewer, Project Art, and **Edit…** on an OpenArt result. A new open starts a clean session on that picture (any unsaved edits in the window are replaced, there is no longer a modal to stop that).
- **Closing:** use the window's tab close button. **Apply to Result** and the paid **Upscale with OpenArt (paid)…** close it themselves (the paid one also opens the OpenArt workspace). Esc no longer closes it; it only leaves Select Region.
- **Project Art:** double-clicking an image in the Project Art gallery selects it and opens it in the Image Editor (designer-requested 2026-12-07). The floating preview (Select Region, Send Region to OpenArt) is now right-click → Open Preview; the Face Generate Texture hint says so.
- A saved window with no picture is dropped when the app reloads (the picture is only in memory); the tab brings it back.
- Opening it from AI Assets (Edit… on a result) switches to the Level Editor, so Apply to Result then needs a trip back to AI Assets to see the result.
- Edits in progress live in the window, so they are lost if the dock is unmounted (for example by switching workspace); the picture itself is kept and reopens fresh.

Browser-verified 2026-12-07: the tab opens the floating window with the empty hint; clicking a texture in the Asset Viewer put "Verify Checker 512x512" in it with all the controls; the free 2x upscale inside the window gave 1024x1024; from AI Assets the tab switched back to the Level Editor and reopened it. Browser-verified with a real mouse (2026-12-07, Chrome-embedded tab): the title bar moved the window up about 34 px, down about 36 px and left about 59 px (stopped at the dock's left edge), after the dragging fix. Before the fix the same drag did not move it. Not verified: docking and re-floating by dragging the tab (dockview's own behaviour, used by Layers), and the Apply to Result close.

Covered by `src/tests/imageEditorWindow.test.js`.

### Scrub fields for parameters (designer-requested 2026-12-07: "make parameters the horizontal scroll we are using. check all of our new additions")

Numeric parameters in the new panels now use the editor-wide scrub field (`ScrubNumberInput`: drag sideways to change, 8 px per step; click without dragging to type; Escape cancels), the same control Details uses, instead of a raw number box or a slider. Changed:

- **Image Editor**: Width, Height, Brightness, Contrast, Saturation (the three adjust sliders became scrub fields; double-click the label to reset to 0). Changes apply as you drag.
- **OpenArt image edit strip**: Width, Height, Brightness, Contrast, Saturation.
- **OpenArt video edit strip**: Fade in, Fade out, Speed.
- **ElevenLabs result trim**: Fade in, Fade out.
- **Video Editor Inspector**: Speed, Volume, Opacity, Fade in / out, Transition length, sequence Width / Height. These are undoable edits, so the field shows the value while you drag and applies **one** edit when you let go (one drag is one Undo step); Escape drops it. Fields now stop at their documented limits (speed 0.25 to 4, volume 0 to 400%, opacity 0 to 100%, sequence size 16 to 7680, transition length 2 up to what fits).

Left as sliders on purpose: the Image Editor **Zoom** and the thumbnail-size sliders, which are view settings, not parameters of the thing being edited. The ElevenLabs generation controls were converted in a follow-up (next section). Not changed: the schema-driven OpenArt generation form, which was not part of this pass.

Browser-verified 2026-12-07 with dispatched pointer events (not a physical mouse): in the Image Editor a 160 px drag left took Width 1024 to 1004 with Height following; Brightness moved with a drag and the label double-click reset it; in the Video Editor a drag took sequence Width 1920 to 1940 and one Undo restored 1920. Covered by `src/tests/scrubParameters.test.js`.

### Help and the ElevenLabs optional settings (designer-requested 2026-12-07: "update all the help and horizontal sliders")

- **ElevenLabs generation controls** were the one new panel still on raw number boxes. Duration, Prompt influence, Stability, Similarity, Style, Speed and Seed are now scrub fields (`OptionalScrubField`, `src/ui/`). They are optional, and blank has always meant "not sent", so an unset field shows a dim starting number with a "default" label (a Seed shows "random") and stores nothing until you change it; a × puts it back to unset. The form still stores a number or `''`, so nothing downstream changed (a real 0 for Style or Seed is sent, covered by `elevenLabsAiAssets.test.js`). Limits are the old boxes' limits (Duration 3 to 600 s for music and 0.5 to 30 s for SFX, the 0 to 1 settings, Speed 0.5 to 2, Seed 0 to 4294967295). The dim starting numbers (0.3, 0.5, 0.75, 0, 1, and 5 or 30 s) are only places to start scrubbing; whether they equal ElevenLabs' own defaults for every model is not checked, which is why the help says so.
- **Help corrected:** the Image Editor Width and Height help said "Press Enter to apply" (they apply as you change them); the OpenArt strip's disabled Apply Size hint said "Type a new size first".
- **Help added:** control-level help for Prompt influence, Stability, Similarity, Style, Speed and Seed in ElevenLabs (they had none), the Video Editor Inspector's sequence Width / Height and transition Length (none before), and a "Drag the number sideways, or click it to type" tip on every scrub field in the Image Editor, the OpenArt image and video strips, the ElevenLabs fades and the Video Editor Inspector.
- **Encyclopedia:** new **Number fields (scrub)** term; the Edit Image entry now covers the scrub fields, collapsible sections, Send to OpenArt / Send to Meshy and saving an unchanged picture; the ElevenLabs and Video Editor entries mention their scrub fields.

Browser-verified 2026-12-07 in the IDE browser with dispatched pointer events (not a physical mouse): in ElevenLabs SFX mode Duration showed 5 dimmed with "default"; a 48 px drag right gave 8 (six 0.5 steps) and showed the ×; a far drag left and right stopped at 0.5 and 30; the × returned it to unset; Prompt influence went 0.3 to 0.45 without float noise. In Speech and Dialogue modes the Stability, Similarity, Style, Speed and Seed fields showed their limits, and every field carried its help id. No raw number input is left in the panel. Covered by `optionalScrubField.test.js`, `scrubParameters.test.js` and `elevenLabsAiAssets.test.js`. Not verified: a physical mouse, hover cards for the new help text on screen, and a real ElevenLabs Estimate or Generate with the new fields (the argv path is unit-tested).

### Collapsible sections (designer-requested 2026-12-07: "consistent with our other panels with the collapse all etc")

The controls column of the window now follows the Texture Editor sidebar and Details: a **Collapse All / Expand All** button on a sticky bar at the top (one button that flips), then collapsible sections View, Orientation, Crop, Grid & Snap, Size, Adjust, Upscale and Send to (chevron header, all open by default). Each section remembers whether it was open (`bloodbound.ui.collapse.imageEditor.*`). A collapsed section does not lose its settings: the crop, size and adjustments live in the window, not in the section. Hover help stays on the individual controls and the Collapse All button, none on the section headers. Browser-checked: Collapse All folded all 8, Expand All reopened them, one header toggled on its own. Covered by `src/tests/imageEditCollapse.test.js`.

### Saving an unedited picture (designer report 2026-12-07: "why cant I save a texture to project art" / "you have to change something")

Save as New Texture and Save to Project Art used to stay disabled ("No changes yet.") until a control was changed, so an unedited texture could not be saved to Project Art. Both now save a copy of the picture as it is. **Apply to Result** still needs a change, because it would replace the OpenArt result with identical pixels. The saved copy is still named `<name> (edited)` even when nothing was changed. Browser-checked: Verify Checker, no edits, Save to Project Art saved `Verify Checker (edited)`. Covered by `src/tests/imageEditSaveUnchanged.test.js`.

### Button rows wrap in a narrow Image Editor (2026-12-07)

Send to (Generation / Meshy / Tripo) and the footer save actions use `flex-wrap` so labels are not clipped when the dock panel or floating window is narrower than the button row. The same wrap pattern was applied to dialog footers and a few other action strips (Outliner, Layers, Details, Checklist).

### Send to OpenArt / Send to Meshy (designer-requested 2026-12-07)

A **Send to** section at the bottom of the window's controls, with two buttons. Both send the picture as it looks now (crop, size and adjustments baked in, PNG), so an unedited picture can be sent too. Both only stage the picture and open the other workspace; they never estimate, generate or spend, and the window closes after a successful send (same as the paid upscale).

- **Send to OpenArt** (`openArtSendPictureAsReference`, or `sendEditedPictureRegionToGeneration` when a crop / Select Region is active): connects to OpenArt (free), uploads the picture as it looks now as the OpenArt reference, sets Mode to Image to image, and opens the OpenArt workspace. **With a crop** (2026-12-15): uses the same region handoff as Project Art — Wall Texture template prompt, selected-region chrome, and cropped `--image` reference (Generation connect completes before the workspace switch so remount cannot wipe the seed). Without a crop it uses the Image Works Reverse prompt or Original prompt when one is present, otherwise it keeps the prompt already in Generation Settings. Then Estimate and Generate… there. Without a connection to OpenArt it says so and stays in the editor.
- **Send to Meshy** (`sendPictureFileToMeshy`): uploads the picture as the Meshy Image-to-3D reference with the preset for its kind (Character for a Project Art picture in a Characters folder, otherwise Prop; Game Prop preset), sets the save folder from a Project Art picture's folder, fills the Meshy texture prompt from the Reverse or Original prompt when one is present, and opens the Meshy workspace. The upload happens first, so a failure leaves you in the editor with the message.
- **Send to Tripo** seeds Image to 3D with the same picture and, when present, the Reverse or Original prompt.
- **Send to Sky Works** (`sendPictureFileToSkyWorks`, 2026-12-26): crops the picture as it looks now to a 2:1 panorama with the Sky Works Crop to 2:1 rule (nothing is stretched; a tall or wide picture keeps the center band), saves that PNG into `Project Content/Environments/` as a flagged sky image, creates a new skybox in `Project Content/Skyboxes/`, and opens Sky Works on that sky. The cropped sky image records `derivedFrom` the source texture, or a saved copy of the picture when Image Works opened a Project Art or OpenArt image. The original picture stays. In Sky Works, click the Sky image to see that picture from before conversion. Convert to HDR stays a Sky Works step.

Browser-verified 2026-12-07: from a Project Art double-click, Send to Meshy opened Meshy with the Game Prop preset and the picture as the reference image; Send to OpenArt opened OpenArt with Image to image selected and the picture staged as the reference (it took several seconds because of the OpenArt connect). Nothing was estimated or generated. Not verified: Send to Meshy for a Characters-folder picture in the browser (unit-tested), and what happens when Meshy has no key.

Browser-verified 2026-12-26: Image Works on Engine Content Verify Checker (512×512) → Send to Sky Works closed Image Works, saved a 512×256 flagged sky image in Project Content/Environments, created sky Verify Checker in Project Content/Skyboxes, and opened Sky Works on that sky with Sky image Verify Checker sky. The check assets were removed afterwards.

Covered by `src/tests/imageEditSend.test.js` and `src/tests/imageEditSendSkyWorks.test.js`.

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

## Verified in the browser, Select Region / grid / view (2026-12-06)

Dialog opened on a generated 1024x512 test picture (no files touched). Wheel zoom went 43% to 67% to 639%
and back; **Fit** reset it; **100%** scaled the frame to exactly 1024 px. Show grid drew a 32 px grid
(`viewBox 0 0 1024 512`). **Select Region** hid the crop box, a drag drew a live box, and releasing made it
the crop box (crop result shown in the footer). With **Snap** on, the same drag landed on 21.875% / 31.25% and
a 384x192 result (all multiples of 32); moving the crop box put its edges on 256 / 640 and 192 / 384;
dragging the SE handle put the corner on 704 / 416. A background drag panned by exactly the mouse movement,
and the crop handles stayed 12 screen px at 3.3x zoom. Esc left Select Region with the dialog open; a second
Esc closed it. Drags were sent as pointer events from the page, not a physical mouse.

## Verified in the browser, OpenArt strip (2026-12-06)

With a local test image staged (no generation, no credits): the strip shows automatically in Text to image and
is disabled with no result; Rotate Right turned 400x200 into 200x400 and wrote `.e1.png`; Crop to Shape 1:1
gave 200x200; typing a width of 100 filled in the height; Apply Size gave 100x100; Apply Adjust and Flip H ran;
sampled pixels matched the expected colours after the chain; only the original and the latest edited file were
left on disk; the **Edit…** dialog showed Apply to Result (disabled until a change), applied a rotation and
closed; **Revert to Original** restored the original file, edit count 0.

Upscale, same session (this ran on the strip's upscale row, before the controls moved into the Edit Image window on 2026-12-06; the upscaler and the OpenArt set-up are the same code, see the Edit Image upscale paragraph below): the status call found the program. **2×** turned a 256x128 test image into 512x256
(about 3 s) and recorded `upscale {scale: 2}`. **4×** turned 512x256 into 2048x1024 (about 3 s). (Only the
sizes were checked then. The 2× picture turned out to be a cropped corner, see "Bug found while testing"
below; fixed 2026-12-07.)
**Re-render with OpenArt…** at 8K on Nano Banana 2 did the following without spending anything: it switched
to Image to image, uploaded the result as the reference, filled the prompt, and set resolution 4K with the
"no 8K" note, plus aspect 16:9, imageCount 1 and autoEnhancePrompt off. No estimate or job was created. The
controls, the test files and the reference upload were put back or removed afterwards. Aspect choice: on a
512x256 result the dropdown listed "Match picture (2:1)" plus Nano Banana 2's ten ratios. Choosing 9:16 set
`aspectRatio` 9:16 and resolution 4K, and showed the reframe note. No estimate or job was created, and the
controls and files were restored and removed.

`src/tests/imageEditUpscale.test.js`: the upscaler argv, a missing program reported without throwing, upscale of
a posted picture through a fake runner (the bigger PNG comes back, temporary files removed on success and on
failure, other scales / empty bodies / GIF refused), the window's rules (blocked reasons, labels), size and
aspect matching with notes, a check that the paid set-up never calls Estimate or Generate, and wiring checks
(no upscale controls left in the strip, the section in the window, the localhost-only route), and that the
server runs at 4× only with the window shrinking for 2×.

## Verified in the browser, Edit Image upscale and click-to-open (2026-12-07)

Edit Image window opened on a generated 256x128 gradient picture with white text (nothing saved):
- **Upscale (AI, free)** at 2×: the footer said "Upscaled 2×: 256×128 → 512×256px", the header size became
  512×256, the Size boxes showed 512 / 256, and both save buttons were enabled. The text's pixel box
  (123,106 to 375,148) was exactly twice the original (62,53 to 187,74), so the picture is the whole image
  enlarged, not a corner.
- **Reset** brought back 256×128. **4×** gave 1024×512 and looked right.
- **Upscale with OpenArt (paid)…** (4K, Match picture): the page made only these calls: OpenArt status, models,
  the form, the reference upload and the Image to image form. There was no estimate and no generate call. The
  window closed, the OpenArt workspace opened in Image to image with the notice "Upscale set up at 4K, 16:9
  … Nothing is spent yet. Press Estimate, then Generate… to run it." Mode and prompt were put back to Text to
  image / empty afterwards.
- **Click to open (Asset Viewer, dispatched mouse events):** Ctrl+click and Shift+click only selected the
  tile (no window opened); a plain click on the texture "Hall Ashlar Stone" opened Edit Image on it
  (2048×2048). Not run in the browser: the other asset kinds (Material Editor, Video Editor, Skybox,
  levels, the preview fallback).

## Not verified (manual)

- Select Region / grid / zoom with a physical mouse and trackpad (the browser check used dispatched pointer
  events), and on a very large picture (zoomed to 1600% the preview uses a 4096 px copy).
- The grid size list (8 to 256 px, powers of two) and the "start off" defaults are an assumption; change
  `GRID_SIZES` / `DEFAULT_GRID` in `gridSnap.js` if you want other sizes.

- A real paid upscale (Estimate → Generate…) and how close the output stays to the input.
- A real paid run from the window's **Upscale with OpenArt (paid)…** (the set-up was verified; nothing was
  submitted).
- The click-to-open editors other than the texture one, and a physical mouse click (see the browser
  paragraph above). Dragging a tile still drags; that was not re-checked in the browser.
- Upscaling a large result (2K+ to 4×) for time and file size; a 4096 px picture is the largest allowed at 4×.
- In a short Result Preview (one-column layout) the strip is clipped, the same as the video strip. Drag the
  strip handle up to see it.
- The right-click **Edit Image** item on a real generated result (same code path as **Edit…**, which was verified).
- Import Texture / Create Material from an edited result (they read the staged file; covered by the staging
  tests, not run through the UI).
- Very large images (8k+) for responsiveness.
- The upscale size limit (4096 px or less on the longest side, for 2× and 4×) is checked in the window;
  the server does not repeat that check, but it refuses a body over 25 MB.
- Editing a Google Drive image (read-only library) and saving it.

## Bug found while testing, fixed

`AssetBrowserContext.jsx` still called `setSelectedAssetId` (the selection became `selectedAssetIds` in commit `90a29ca`)
in nine create / import / duplicate paths, so they threw "setSelectedAssetId is not defined" after the asset had already
been saved. They now call `selectAsset`, and `assetBrowserSelection.test.js` fails if the old name returns. Edit Image
still passes `select: false` on purpose, so the Content Browser keeps whatever the user had selected.

The free **2×** upscale (found 2026-12-07 in the browser) returned a 2×-sized picture that was only the top-left corner of the 4× picture, because `realesrgan-x4plus` is only valid at `-s 4`. The runner and the server now accept 4× only; the window makes 2× by shrinking the 4× result, and `imageEditUpscale.test.js` refuses a 2× request.

## Click to open an asset (designer-requested 2026-12-06)

In the Asset Viewer a **single click** selects the asset (Details / assigning) and a **double-click** opens it in its editor (`src/editor/assets/assetOpen.js`): a texture opens **Edit Image**, a material the Material Editor, a video opens Movie Works (the clip is placed on the timeline at the playhead, the same as before), a skybox the Skybox Editor, a level opens the level (the existing unsaved-changes confirmation still applies), and anything else the existing preview. Ctrl / Shift / Alt + click multi-select (add, range, remove), and dragging a tile still drags. Folder tiles still open on double-click. The Texture Editor panel for a texture is reached with right-click -> Open Preview. Project Art gallery images are unchanged: a click there is still selection. Covered by `src/tests/assetOpenClick.test.js`.
