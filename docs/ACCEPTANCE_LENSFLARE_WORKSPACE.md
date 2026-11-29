# Acceptance — Lensflare workspace

Named lensflare Content Browser assets under **Lensflares/**, authored in a Texture Editor–style workspace (preview left, sidebar right), applied to lights via Apply or Details → Load preset….

## Behaviour

- Workspace tab **Lensflare** (next to AI Assets) opens `LensflareWorkspace`.
- Library assets: Soft / Bright / Red Hot / Star / Sci-Fi Flare (seeded) plus Create / Duplicate / Save / Cancel. Procedural shapes include stars (4-point, 8-point, nova) and sci-fi (spark, energy burst) alongside photographic main/hex/ring/streak/iris/cross/ghost/halo.
- Elements: enable/disable, texture/shape, color, size (px), distance 0–1, **opacity** 0–1, **falloff** 0–1; **Generate…** (procedural soft additive shapes) or Import image… for a new texture tagged lensflare. Disabled elements stay in the asset but are skipped in preview / Play.
- **Apply to selected lights** bakes `lensflareElements` + `lensflareAssetId` + enables lensflare (undoable).
- Details → Light → Lensflare: built-in soft/bright/none + **Load preset…** from library.
- Play uses baked elements (no live asset resolve required).
- Runtime dims sprites by `opacity × (1 − distance × falloff)` (defaults: opacity 1, falloff 0.7 → full at distance 0, ~30% at 1).
- Viewport **Flare** chip (next to Fog / Mist) toggles lensflare preview per pane; Play always shows authored flares.

## Verify

- Automated: `lensflareAssets.test.js` (kind/folder/workspace, definition normalize, light `lensflareAssetId`, help, texture recipes).
- Manual: Lensflare workspace → Element → Generate shape (e.g. Anamorphic Streak) → Generate… → preview updates → Save → Level Editor select light → Apply (or Details Load preset…) → perspective view shows flare.
