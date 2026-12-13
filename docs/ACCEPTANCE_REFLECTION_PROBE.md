# Reflective materials + Reflection Probe — acceptance

**Date:** 2026-12-07  
**Automated:** `src/tests/reflectionProbe.test.js` (+ updates in `batch4Environment.test.js`)

## What shipped

- **Reflection** category on materials: **Reflective**, **Env Map Intensity**, **Planar Mix**, **Roughness**, **Metalness** (`MaterialDefinition`). **New** materials default Reflective **off** (opt-in). **Normalize** treats a missing Reflective field as **on** so older disk assets keep IBL/SSR; missing **Planar Mix** defaults to ~0.28 (0 turns planar off; vertical walls are skipped by the planar reflector, `PLANAR_MIN_FACING_UP` 0.4). Off forces effective env-map intensity to 0 (no IBL / probe sampling) and excludes the mesh from planar reflections and **SSR** receivers. Shared UI: Material Editor **Reflection** collapsible + Details → Selected Surface **Reflection** (`MaterialReflectiveControls`) — Selected Surface only after a **surface material override**; saving Reflection **forks** a unique material when the asset is shared so other faces stay unchanged. Planar Mix dials character-reflection strength. Roughness/Metalness maps stay under **Surface response**.
- **Reflection Probe** Environment actor (`envType: 'reflectionProbe'`): chrome sphere proxy (Skybox-preview style: metalness 1, roughness ~0.04), CubeCamera + cube RT, influence radius / resolution / update mode in Details.
- Runtime assigns the nearest probe cube map to Reflective materials inside the influence sphere; outside probes, materials fall back to the world environment map.
- **Floor character reflections** use a planar blended Reflector on Reflective + low-roughness floors (**no PP**). Optional **SSR** is separate — see [`ACCEPTANCE_SSR.md`](./ACCEPTANCE_SSR.md). Probes remain for local IBL chrome only.
- **2026-12-07 fix:** empty cube RTs are not assigned until the first CubeCamera capture; chrome ball always samples `scene.environment` (never the local cube); sphere + CubeCamera sit on the floor pivot (not buried) so capture is not taken from inside the floor mesh.
- **2026-12-07 fix:** Creation toolbar **drag** payload omitted `envType`, so dropping Reflection Probe (and other Environment tools) always placed **water2** — a dark rectangular slab. Drag now includes `envType` / `primitive`.
- **2026-12-07 fix:** async env finish now stamps `actorId` / `pickable` on meshes so the chrome sphere can be selected in the viewport (not only from the Outliner).
- **2026-12-07 fix:** chrome ball uses the CubeCamera capture once ready (room reflections); selection tint is skipped on the probe proxy so yellow overlay does not hide the mirror look.

## Automated checks

| Check | Covered by |
| --- | --- |
| `reflective` default / `effectiveEnvMapIntensity` | `reflectionProbe.test.js` |
| Factory stamps `bbReflective` + intensity 0 when off | `reflectionProbe.test.js` |
| Probe normalize / factory / serialize / toolbar / help ids | `reflectionProbe.test.js`, `batch4Environment.test.js` |
| Chrome sphere + dispose; nearest-probe assignment | `reflectionProbe.test.js` |

## Manual browser checklist

| Check | Expected |
| --- | --- |
| Material Editor → Reflection → Reflective off | Material stops picking up HDRI / probe chrome; Env Map Intensity scrub disabled |
| Details material editor | Same Reflection category (shared form) |
| Surface tool → pick face → Details Selected Surface | Fill tint on that face only. Reflection after Surface material; shared assets fork on save; Planar Mix dials sparkle on that face only |
| Toolbar Environment → Reflection Probe | Places upright chrome sphere |
| Nearby Reflective mesh inside Influence radius | Uses local probe capture |
| Mesh outside all probes | World environment again |
| Update mode Once (default) | Captures once after a short warm-up; Recapture re-captures. Realtime refreshes (throttled, one probe capture per frame in total) |
| `player.html?level=…` with a probe | Level loads; chrome sphere visible; Reflective mats still work |

## Related

- Floor / character screen-space reflections: [`ACCEPTANCE_SSR.md`](./ACCEPTANCE_SSR.md)

## Out of scope (this pass)

Box influence / blend falloff; baking probes to disk; replacing planar Mirror (`reflector`); more than six concurrent planar RTs.
