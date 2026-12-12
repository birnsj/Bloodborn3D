# Reflective materials + Reflection Probe — acceptance

**Date:** 2026-12-07  
**Automated:** `src/tests/reflectionProbe.test.js` (+ updates in `batch4Environment.test.js`)

## What shipped

- **Reflective** checkbox on materials (`MaterialDefinition.reflective`). **New** materials default **off** (opt-in). **Normalize** treats a missing field as **on** so older disk assets keep IBL/SSR. Off forces effective env-map intensity to 0 (no IBL / probe sampling) and excludes the mesh from planar floor reflections and **SSR** receivers. Shared UI: Material Editor + Details via `MaterialDefinitionForm`. Level Details → **Selected Surface** also shows Reflective + Env Map Intensity at the top (edits the face material, or the actor material if none).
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
| Material Editor → Surface response → Reflective off | Material stops picking up HDRI / probe chrome; Env Map Intensity scrub disabled |
| Details material editor | Same Reflective control (shared form) |
| Surface tool → pick face → Details Selected Surface | Reflective + Env Map Intensity at top; edits face material (or actor material) |)
| Toolbar Environment → Reflection Probe | Places upright chrome sphere |
| Nearby Reflective mesh inside Influence radius | Uses local probe capture |
| Mesh outside all probes | World environment again |
| Update mode Once | Captures when built / first tick; Realtime refreshes (throttled) |
| `player.html?level=…` with a probe | Level loads; chrome sphere visible; Reflective mats still work |

## Related

- Floor / character screen-space reflections: [`ACCEPTANCE_SSR.md`](./ACCEPTANCE_SSR.md)

## Out of scope (this pass)

Box influence / blend falloff; baking probes to disk; Reflective changing metalness/roughness; replacing planar Mirror (`reflector`); multi-floor concurrent planar RTs.
