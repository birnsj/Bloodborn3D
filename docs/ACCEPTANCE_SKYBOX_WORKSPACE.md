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
- Skybox workspace: Library (select, New, Duplicate), Sky (name, HDR image, colour, rotation, exposure), Lights (key colour/intensity/direction, fill, rim, ambient colour/intensity), Save / Revert with dirty state and a leave-workspace guard. The left preview shows the sky behind a mirror sphere and a matte sphere on a dark ground; drag to look around.
- Every 3D preview Sky Box picker (Material Editor, Characters, Animation, Meshy results, Asset Viewer mesh/material, PBR generator) lists the project's Skybox assets plus **Studio** (the original no-sky look). An HDR sky is drawn as the backdrop and used for reflections. The picker's Rotate slider adds to the sky's own rotation. With no Skybox assets in the registry the six flat presets are offered instead. Old saved choices (`day`) still resolve.
- A flat-colour Skybox gives a backdrop and lights only; mirror surfaces reflect nothing because there is no environment image.
- Not used for World Settings / Play yet (the level's own environment is unchanged).

## Verify

- Automated: `skyboxAssets.test.js` (definition normalize/dirty/duplicate, registry meta round-trip, kind/folder/catalog card, plugin endpoints and client, tab order and help, Asset Viewer double-click, library fallback, flat sky apply/update/dispose, no rebuild on rotate); `materialEditorWindow.test.js` (built-in sky ids).
- Verified live in the IDE browser: Skybox tab after Lensflare; Studio HDR shows the HDR backdrop and mirror reflections; Sunset shows the flat sky; picking an HDR on a draft updates the preview and marks it Unsaved; Revert clears it; double-click Sunset in the Asset Viewer opens the workspace on it; Characters picker lists the project skies and Studio HDR renders behind the capsule.
- Manual still needed: Save round-trip with a changed exposure/rotation, New / Duplicate, Animation / Meshy / PBR preview pickers, the Asset Viewer mesh/material previews with an HDR sky, and the standalone player (not touched; skies are editor-preview only).
