# Acceptance — Lensflare workspace

Named lensflare Content Browser assets under **Lensflares/**, authored in a Texture Editor–style workspace (preview left, sidebar right), applied to lights via Apply or Details → Load preset….

## Behaviour

- Workspace tab **Lensflare** (next to AI Assets) opens `LensflareWorkspace`.
- Library assets: Soft / Bright / Red Hot / Star / Sci-Fi Flare (seeded) plus Sunburst / Anamorphic Bloom / Starburst / Orb Chain (source-bloom presets: the distance-0 element is the largest and sizes shrink with distance; tagged `source-bloom`) plus Create / Duplicate / Save / Cancel. Procedural shapes include stars (4-point, 8-point, nova) and sci-fi (spark, energy burst) alongside photographic main/hex/ring/streak/iris/cross/ghost/halo.
- Elements: enable/disable, texture/shape, color, size (px), distance 0–1, **opacity** 0–1, **falloff** 0–1; **Generate…** (procedural shapes + live **Smooth** blur preview thumbnail, then bake/import) or Import image… for a new texture tagged lensflare. Disabled elements stay in the asset but are skipped in preview / Play.
- **Apply to selected lights** bakes `lensflareElements` + `lensflareAssetId` + enables lensflare (undoable).
- Drag a Lensflares/ asset from the Asset Viewer onto a light in the viewport (or onto empty space with lights selected) to bake the same fields.
- Asset Viewer tiles show the first element’s texture thumbnail (not a blank color swatch).
- Details → Light → Lensflare: built-in soft/bright/none + **Load preset…** from library.
- Play uses baked elements (no live asset resolve required).
- Runtime dims sprites by `opacity × (1 − distance × falloff)` (defaults: opacity 1, falloff 0.7 → full at distance 0, ~30% at 1).
- Stack **Spread** (default 1) multiplies each element’s `distance` along the light→camera axis (clamped 0–1). Authored on the asset and baked as `lensflareSpread` on the light.
- Viewport **Flare** chip (next to Fog / Mist) toggles lensflare preview per pane; Play always shows authored flares.

## Verify

- Automated: `lensflareAssets.test.js` (kind/folder/workspace, definition normalize, light `lensflareAssetId`, help/encyclopedia, texture recipes, source-bloom preset sizes and registry entries); Academy lesson `lensflare-workspace` in `tutorials.test.js`.
- Manual: Lensflare workspace → hover Spread / Smooth / Generate… (Show Hover Help on) → Generate… → Save → Apply or drag onto a light → Flare chip. Help → Encyclopedia… → Lensflare asset / Spread / Flare chip. Academy → Lensflare Workspace.
- Manual: Lensflare workspace → Element → Generate shape (e.g. Anamorphic Streak) → Smooth slider → Generate… → preview updates → Save → Level Editor select light → Apply (or Details Load preset…) → perspective view shows flare.
