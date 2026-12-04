# Acceptance — Skybox assets and workspace

Skybox is a Content Browser asset kind (folder **Skyboxes/**, files under `public/assets/skyboxes/`). Double-click one in the Asset Viewer to edit it in the **Skybox** workspace (top bar, right after Lensflare).

## Data (engine-neutral)

`src/skybox/SkyboxDefinition.js`, `schemaVersion` 1:

`{ type:'skybox', id, name, imageAssetId|null, backgroundColor, rotation (0–360), exposure (0.1–4), lighting{ keyColor, keyIntensity, keyDirection[3], fillIntensity, rimIntensity, ambientColor, ambientIntensity }, createdAt, updatedAt }`

- `imageAssetId` is a texture asset id (an HDR/EXR environment map). No Three.js objects or class names are stored.
- The registry entry's `meta` carries the full sky, so previews build their list from the registry without file reads.
- Seeded by `node scripts/seedSkyboxes.mjs` (dev server running): **Studio HDR** (uses the existing `tex_batch1_studio` Poly Haven CC0 HDR) plus the six flat presets Day / Overcast / Dawn / Sunset / Night / Neutral.

## Behaviour

- Dev asset API: `POST ?action=create-skybox`, `PUT ?action=skybox&id=`, `GET ?action=skybox&id=` (localhost-only, same as Lensflare).
- Skybox top bar (same `bb-level-toolbar` bar as the Level editor): Grid, Rot, Scale, Snap and Gizmo space, using the same shared fields and the same global settings as the Level top bar, locked during Play. It is shown even with no Skybox selected; the Skybox preview has no grid yet, so these values only change the Level editor until the placement phase.
- Skybox workspace: Library (select, New, Duplicate), Sky (name, HDR image, colour, rotation, exposure), Lights (key colour/intensity/direction, fill, rim, ambient colour/intensity), Save / Revert with dirty state and a leave-workspace guard. The left preview shows the sky behind a mirror sphere and a matte sphere on a dark ground; drag to look around.
- Every 3D preview Sky Box picker (Material Editor, Characters, Animation, Meshy results, Asset Viewer mesh/material, PBR generator) lists the project's Skybox assets plus **Studio** (the original no-sky look). An HDR sky is drawn as the backdrop and used for reflections. The picker's Rotate slider adds to the sky's own rotation. With no Skybox assets in the registry the six flat presets are offered instead. Old saved choices (`day`) still resolve.
- A flat-colour Skybox gives a backdrop and lights only; mirror surfaces reflect nothing because there is no environment image.
- **Ground colour** (`groundColor`, default `#3c3c3c`) sets the ground disc in the Skybox preview and in the Characters / Animation / Meshy previews. It is not used in levels.
- **World Settings → Scene → Skybox** stores `scene.skyboxAssetId` on the level (null = unchanged behaviour). When it resolves, the Skybox's HDR image, colour, rotation and exposure replace the applied background / environment fields (HDR → Environment background + IBL; no HDR → solid colour); the authored fields are kept in the level but unused, and Reset environment clears the Skybox. The Skybox's preview lights are NOT applied: the level keeps its own lights. Works in editor viewport, editor Play and the standalone player (`createStaticAssetResolver.getSkyboxDefinition`). An unknown id falls back to the authored fields.

## Verify

- Automated: `skyboxAssets.test.js` (definition normalize/dirty/duplicate, registry meta round-trip, kind/folder/catalog card, plugin endpoints and client, tab order and help, Asset Viewer double-click, library fallback, flat sky apply/update/dispose, no rebuild on rotate, Skybox top bar shares the grid and snap fields and markup with the Level bar and is mounted above the workspace); `skyboxGridSnapBar.test.js` (mounted bar: grid size writes the shared state, snap toggle writes it and disables rotation and scale snap while off); `materialEditorWindow.test.js` (built-in sky ids).
- Verified live in the IDE browser: Skybox tab after Lensflare; Studio HDR shows the HDR backdrop and mirror reflections; Sunset shows the flat sky; picking an HDR on a draft updates the preview and marks it Unsaved; Revert clears it; double-click Sunset in the Asset Viewer opens the workspace on it; Characters picker lists the project skies and Studio HDR renders behind the capsule.
- Also verified live: the standalone player on a temporary copy of `test-room` with `skyboxAssetId: sky_studio_hdr` is lit by the HDR (bright room) while the unmodified `test-room` stays dark (temp file removed).
- Manual still needed: the Skybox top bar in the browser (it matches the Level bar's look; both show the same values; Play disables the fields), the World Settings Skybox dropdown in the editor (new control, covered by source tests only), Play from the editor with a Skybox, a skybox visible as a background (the test room is enclosed), Save round-trip with a changed exposure/rotation/ground colour, New / Duplicate, Animation / Meshy / PBR preview pickers, and the Asset Viewer mesh/material previews with an HDR sky.
