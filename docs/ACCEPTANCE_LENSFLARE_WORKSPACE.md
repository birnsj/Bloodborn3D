# Acceptance — Lensflare workspace

Named lensflare Content Browser assets under **Lensflares/**, authored in a Texture Editor–style workspace (preview left, sidebar right), applied to lights via Apply or Details → Load preset….

## Behaviour

- Workspace tab **Lensflare** (next to AI Assets) opens `LensflareWorkspace`.
- Library assets: Soft Flare, Bright Flare, Red Hot Flare (seeded) plus Create / Duplicate / Save / Cancel.
- Elements: enable/disable checkbox, texture/shape, color, size (px), distance 0–1; **Generate…** (procedural soft additive shapes) or Import image… for a new texture tagged lensflare. Disabled elements stay in the asset but are skipped in preview / Play.
- **Apply to selected lights** bakes `lensflareElements` + `lensflareAssetId` + enables lensflare (undoable).
- Details → Light → Lensflare: built-in soft/bright/none + **Load preset…** from library.
- Play uses baked elements (no live asset resolve required).
- Runtime dims secondary sprites by `distance` (full at 0 → ~30% at 1) so ghosts fall off photographically.
- Viewport **Flare** chip (next to Fog / Mist) toggles lensflare preview per pane; Play always shows authored flares.

## Verify

- Automated: `lensflareAssets.test.js` (kind/folder/workspace, definition normalize, light `lensflareAssetId`, help, texture recipes).
- Manual: Lensflare workspace → Element → Generate shape (e.g. Anamorphic Streak) → Generate… → preview updates → Save → Level Editor select light → Apply (or Details Load preset…) → perspective view shows flare.
