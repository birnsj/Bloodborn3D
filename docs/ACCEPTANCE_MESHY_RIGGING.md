# Acceptance — Meshy Auto-rig + Characters v0

## Behaviour

### Auto-rig (AI Assets → Meshy Results)
- After a **succeeded** Image-to-3D job (not already a rig job): **Height (m)** + **Auto-rig…**
- Spend gate: estimate → confirm (~5 credits) → `meshy rigging create --input-task-id … --height-meters …`
- On success: preview swaps to the skinned GLB; **Import Model** writes to Content Browser Meshes
- Import uses **bind-pose mesh height** for skinned Meshy rigs (Armature scale 0.01 must not drive a 100× wrap). Scale only when bind-pose height is short of `height_meters`; wrapper parent scale when needed (never mutate Armature scale / IBMs)
- **Create Character** imports if needed, creates `public/characters/<id>.json`, opens Characters workspace

### Characters workspace v0
- Replaces the Characters placeholder (live in workspace nav)
- List / New / Rename / Delete character docs (`name` + `meshAssetId` + optional height / Meshy rig task id)
- Bind-pose mesh preview only — no clip playback, no level Character component, no player runtime
- Preview overlays: **Show Rig** (SkeletonHelper when the GLB is skinned), **Scale marks** (eye 1.6 / Meshy 1.7 / import 1.75 / wall 3.0 m from mesh floor), **Metrics…** opens Encyclopedia → Building set

## Verify

- Automated: `meshyRigging.test.js`, `characterSchema.test.js`, `characterPreviewOverlays.test.js`
- Manual: Character Image-to-3D → Auto-rig → approve → Import → Create Character → Characters tab shows bind-pose preview; toggle Show Rig / Scale marks; Metrics… opens Building set; Esc/discard still works on Meshy results
