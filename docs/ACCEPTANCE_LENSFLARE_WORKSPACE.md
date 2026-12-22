# Acceptance — Lensflare Editor

Named lensflare Content Browser assets under **Lensflares/**, authored in a Texture Editor–style floating tool window (preview left, sidebar right), applied to lights via Apply or Details → Load preset….

## Behaviour

- Top-bar **Lensflare** button (after Skybox), Level → Open Lensflare Editor, or Asset Viewer double-click on a Lensflares/ asset opens the **Lensflare Editor** floating dock panel — same path as Materials / Particles / Skybox (not a full top-bar workspace; converted 2026-12-17).
- Library assets: Soft / Bright / Red Hot / Star / Sci-Fi Flare (seeded) plus Sunburst / Anamorphic Bloom / Starburst / Orb Chain (source-bloom presets: the distance-0 element is the largest and sizes shrink with distance; tagged `source-bloom`) plus Create / Duplicate and always-visible **Save / Cancel** in Library. Registers with File → **Save All**; focused **Ctrl+S** saves the dirty draft. Procedural shapes include stars (4-point, 8-point, nova) and sci-fi (spark, energy burst) alongside photographic main/hex/ring/streak/iris/cross/ghost/halo.
- Elements: enable/disable, texture/shape, color, size (px), distance 0–1, **opacity** 0–1, **falloff** 0–1; **Generate…** (procedural shapes + live **Smooth** blur preview thumbnail, then bake/import) or Import image… for a new texture tagged lensflare. Disabled elements stay in the asset but are skipped in preview / Play. Size, Distance, Opacity, Falloff, Smooth, and Identity **Spread** are **scrub fields** (not range sliders).
- **Apply to selected lights** bakes `lensflareElements` + `lensflareAssetId` + enables lensflare (undoable).
- Drag a Lensflares/ asset from the Asset Viewer onto a light in the viewport (or onto empty space with lights selected) to bake the same fields.
- Asset Viewer tiles show the first element’s texture thumbnail (not a blank color swatch).
- Details → Light → Lensflare: built-in soft/bright/none + **Load preset…** from library.
- Play uses baked elements (no live asset resolve required).
- Runtime dims sprites by `opacity × (1 − distance × falloff)` (defaults: opacity 1, falloff 0.7 → full at distance 0, ~30% at 1).
- Stack **Spread** (default 1) multiplies each element’s `distance` along the light→camera axis (clamped 0–1). Authored on the asset and baked as `lensflareSpread` on the light.
- Viewport **Flare** chip (next to Fog / PP) toggles lensflare preview per pane; Play always shows authored flares.
- **Soft look / textures:** Seed textures bake **white RGB + luminance alpha** (additive soft discs). Soft preset uses a tight main core + faint hex/ring ghosts (not a milky plate). Lights with lensflare enabled use a **starburst** editor icon (no dark bulb disc).
- **Runtime (vendored Lensflare):** Host mesh does not write color/depth; sprites are additive One/One with `depthTest: false` (avoids floor crescents). Framebuffer occlusion RTT is **off** (that path punched PP discs / blink). **Wall block:** `applyLensflareWallOcclusion` hides the whole flare when a solid mesh sits between the camera and the light (editor, Play, and `player.html`). Ortho panes still hide flares entirely.

## Verify

- Automated: `lensflareAssets.test.js` (kind/folder/dock registration, definition normalize, light `lensflareAssetId`, help/encyclopedia, texture recipes, source-bloom preset sizes and registry entries); `lensflareEditorWindow.test.js` (session + dock / nav / menu / Asset Viewer open path); `lensflareOcclusion.test.js` (camera→light ray hides flares behind a wall); `batch3Lighting.test.js` (vendored path, no RTT); `scrubParameters.test.js` (Lensflare Editor scrub fields + help tips); Academy lesson `lensflare-workspace` in `tutorials.test.js`.
- Manual: Top-bar Lensflare → hover Spread / Smooth / Generate… (Show Hover Help on) → scrub Smooth → Generate… → Save → Apply or drag onto a light → Show → Flare. Help → Encyclopedia… → Lensflare asset / Spread / Number fields / Flare (viewport Show). Academy → Lensflare Editor.
- Manual: Lensflare Editor → Element → Generate shape (e.g. Anamorphic Streak) → Smooth scrub → Generate… → preview updates → Save → Level Editor select light → Apply (or Details Load preset…) → perspective view shows flare.
- Manual: Place a soft flare light inside a closed room → view from outside with Flare on → flare must not show through walls; move the camera into the room (clear line of sight) → flare returns.
- **2026-12-17 dock float:** re-verify top-bar Lensflare button + Asset Viewer open the float (manual).
