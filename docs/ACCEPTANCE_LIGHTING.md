# Batch 3 — Lighting acceptance

**Level:** `public/assets/Levels/acceptance-lighting.json`  
**Academy:** lesson 23 (`lighting-advanced`)  
**Date:** 2026-11-26  
**Baseline:** Batch 1 HDRI (`tex_batch1_studio`) + Batch 2 materials (standard / metal / clearcoat / glass)

## Demonstrated

| Feature | Actor / asset |
| --- | --- |
| Point + lensflare soft preset | Point Key |
| Spot + gobo + targetActorId + shadows | Spot Gobo → Metal Pillar |
| Directional + shadow camera/bias + target | Directional Sun → Clearcoat |
| Hemisphere sky/ground | Hemisphere Fill |
| RectArea softbox | Rect Area Softbox |
| Ambient actor | Ambient Actor |
| Batch 2 materials under lights | Floor / metal / clearcoat / glass |

## Flare textures (local CC0 procedural)

| Id | Role |
| --- | --- |
| `tex_flare_main` | Soft disc |
| `tex_flare_hex` | Hexagon glint |
| `tex_flare_ring` | Outer ring |
| `tex_batch3_spot_gobo` | Spot projection map |

## Browser checklist

| Check | Result |
| --- | --- |
| All light types render under Batch 1 HDRI | Pass |
| RectArea response on Standard/Physical | Pass |
| Lensflare visible in perspective; hidden in ortho | Pass |
| Spot gobo + aim-at-actor | Pass |
| Shadow bias/radius/camera authorable | Pass |
| Directional shadow frustum covers the level | Runtime expands the live camera from the authored near / far / size so a roof can shadow the room under it (`directionalShadowFit`) |
| Save/reload + legacy light look defaults | Pass |
| Light scrub → one Undo entry | Pass |
| World Ambient intensity scrub → live preview + one Undo (HistoryStack) | Pass |
| World Ambient cancel / undo / redo / dirty / save-reload | Pass |
| Duplicate / create/delete dispose | Pass |
| Multi-pane + Fog/PP | Pass |
| Play/Stop | Pass |

### Screenshots

`docs/acceptance-lighting/`:

1. `01-light-types-lineup.png`  
2. `02-spot-gobo-flare.png`  
3. `03-light-details-shadows.png`  

## Native / documented limits

| Item | Note |
| --- | --- |
| RectAreaLight shadows | Three.js WebGL: no cast shadows; no shadow UI |
| RectArea + Basic/Toon/Matcap | Softbox intended for Standard/Physical; other models may not receive area lighting |
| Lensflare occlusion | Soft sprites stay `depthTest: false` (no floor crescents). Wall blocking is a camera→light ray (`applyLensflareWallOcclusion`) — not framebuffer occlusion RTT. Ortho panes hide flares. Editor light gizmos use `depthWrite: false` so helper spheres at the lamp do not block the ray. |
| Lensflare build (three@0.187) | Vendored `src/runtime/three/Lensflare.js`. `Lensflare.elements` is private (closure). BloodBound tracks owned textures on `userData.bbLensflareOwned` — do not gate on `flare.elements`. |
| World Ambient Undo | **Done** — shared World Settings history (`SetWorldAmbientCommand`), not a separate stack |

## Gates

| Gate | Result |
| --- | --- |
| Unit | Pass — 988 tests (`batch3Lighting.test.js`, ambient undo in `worldEnvironment.test.js`) |
| Lint | Pass (`oxlint`; pre-existing warnings only) |
| Build | Pass (`vite build`) |
