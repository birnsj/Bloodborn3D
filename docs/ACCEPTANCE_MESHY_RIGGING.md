# Acceptance — Meshy Auto-rig + Characters v0

## Behaviour

### Auto-rig (AI Assets → Meshy Results)
- After a **succeeded** Image-to-3D job (not already a rig job): **Height (m)** + **Auto-rig…**
- Spend gate: estimate → confirm (~5 credits) → `meshy rigging create --input-task-id … --height-meters …`
- On success: preview swaps to the skinned GLB; **Import Model** writes to Content Browser Meshes
- **Show Rig** on the bar under the workspace tabs (same checkbox as Avatars and Motion Shop) draws the skeleton on the result preview when the GLB is skinned. **Measuring** is a chip on the result preview and toggles the Metrics height ruler. The same chip is on every 3D display.
- Import uses **bind-pose mesh height** for skinned Meshy rigs (Armature scale 0.01 must not drive a 100× wrap). Scale only when bind-pose height is short of `height_meters`; wrapper parent scale when needed (never mutate Armature scale / IBMs)
- **Create Character** imports if needed, creates `public/characters/<id>.json`, opens the Avatars window

### Avatars (Characters) v0
- Live in the top bar. **2026-12-21:** opens as a floating dockable window over Level Editor, Project Art, AI Assets, or Whiteboard.
- List / New / Rename / Delete character docs (`name` + `meshAssetId` + optional height / Meshy rig task id)
- Mesh picker lists **skeletal assets only** (rigged / `hasSkinned` / Meshy rigging imports)
- Right inspector: **Rig check** (Test/* procedural), **Settings** (height), **Ragdoll** (meshyrig-first Rapier limp: floor + capsules in bone world meters incl. Armature 0.01 / import wrap; soft spherical joints along real bone parents; presets Apply / Save as… / Delete; stops Test/* on death). Motion prompting / clip library live in **Motion Shop**
- Mesh preview for body/rig; no level Character component, no player runtime
- Preview overlays: **Show Rig** (SkeletonHelper when the GLB is skinned), **Scale marks** (eye 1.6 / Meshy 1.7 / import 1.75 / wall 3.0 m from mesh floor), **Metrics…** opens Encyclopedia → Building set

## Verify

- Automated: `meshyRigging.test.js`, `characterSchema.test.js`, `characterPreviewOverlays.test.js`, `listMeshAnimationClips.test.js`, `previewTestClips.test.js`, `stripRootMotion.test.js`, `meshyTextToMotion.test.js`, `animationClipSchema.test.js`, `measuringRigBar.test.js`
- Manual: Character Image-to-3D → Auto-rig → approve → Import → Create Character → Avatars (Test/Wave, Settings, Ragdoll, Show Rig / Metrics; RMB rename/delete); Motion Shop → target character → TTM → Add to library; Disable root motion on/off; Esc/discard still works on Meshy results

