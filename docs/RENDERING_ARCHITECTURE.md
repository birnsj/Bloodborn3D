# Rendering architecture

How lighting, materials and reflections work in BloodBound3D after the 2026-12 stabilization (Phases 0
to 6). Read this before changing anything in `src/runtime` that draws, `src/materials`, the Environment
component, post-processing or quality presets. It describes what the code does now; the audit and the
plan it came from are in `docs/ROADMAP.md` and `docs/perf/`.

Scope: the shared runtime used by the editor, Play, Launch Game and `player.html`. There is one render
path (`GameRuntime` + `SceneView`); the standalone player must keep working with it (see `AGENTS.md`).

## Who owns what

| Concern | Owner | Notes |
| --- | --- | --- |
| Surface look | **Material** (`MaterialDefinition`) | PBR fields, maps, shading model, UV. One scalar, `envMapIntensity` (UI: Env Map Intensity), says how much environment and probe light it takes (0 = none). A material never allocates a render pass. |
| Material reuse | **Material instance** | Same `material` asset with `parentId` and sparse `overrides`, one level. Resolved by the pure `resolveMaterialInstance` before the runtime sees it. |
| Environment light | **World Settings** | HDRI / sky, intensity, rotation, fog, optional `LightProbe`. `WorldEnvironmentController` owns the PMREM. |
| Tone mapping and exposure | **World Settings → Renderer** | One author for renderer and composer. Post Processing has no tone-mapping or exposure controls of its own. |
| Local reflections (static) | **Reflection Probe** actor | Cube capture, default `updateMode: once`, **Recapture** action. Realtime is opt-in and capped. |
| Live reflections on one surface | **Planar Reflector** actor | An Environment actor bound to `targetActorId` + `surfaceId`. Plane and bounds come from the bound face, so nothing is placed or aligned by hand. Parented under its target. |
| Opaque planar mirror, water, refraction | **Mirror / Water / Refractor** actors | Own passes, unchanged. |
| Screen-space reflections | **World Settings → Post Processing → SSR** | Independent supplement. Eligibility is roughness only (`maxRoughness`, graded fade), never a material flag. Skips meshes that have a planar reflector. |
| God Rays | **World Settings → Post Processing → God Rays** | Needs a `lightActorId`. The runtime attaches a source mesh on that light and adds the effect once the mesh exists. The source stays drawable for the light pass and is skipped by picking. A later apply with the same source updates parameters in place. Screen-space glow when looking toward the sun. |
| Light shafts | **World Settings → Fog → Volumetric → Light shafts** | Shadow-aware sun scattering inside the existing volumetric raymarch. Off by default. Uses the God Rays directional when that light casts shadows, otherwise the first shadow-casting Directional Sun. Volume Steps set quality. PCF and Basic shadows only. The volume follows the camera world position so Play and the player stay aligned with a pawn-parented camera. |
| Cost limits | **Quality preset** | Fixed engine data (`src/core/renderQuality.js`). Clamps runtime budgets, never changes authored data. |
| Shadow cost | **Shadow frame gate + static cache** | One shadow update per frame, none when nothing that casts a shadow changed. |

`reflective` and `planarMix` still exist on old material files as read-only legacy fields. They do not
gate IBL, probes, SSR or planar allocation. `LEGACY_MATERIAL_PLANAR_ALLOCATION` (in
`planarFloorReflector.js`) is the rollback switch and is off.

## Data flow

```mermaid
flowchart LR
  Material["Material / instance"] --> PBR["PBR shading"]
  World["World Settings: HDRI, sky, fog, tone mapping"] --> SceneEnv["scene.environment"]
  SceneEnv --> PBR
  Probe["Reflection Probe (once)"] --> PBR
  Planar["Planar Reflector actor"] --> PlanarPass["Blended planar pass"]
  Mirror["Mirror / Water / Refractor"] --> OwnPass["Own passes"]
  SSR["SSR (post-processing)"] --> SSRPass["Screen-space pass"]
  Quality["Quality preset"] -. clamps .-> Planar
  Quality -. clamps .-> SSR
  Quality -. clamps .-> Probe
  Quality -. clamps .-> Shadows["Shadows, pixel ratio, MSAA"]
```

Default interactions: planar and SSR do not double up on the bound mesh; to stop a floor taking
environment reflection as well as the planar pass, lower its Env Map Intensity; planar, mirror, water and
refraction keep their hide lists and depth-recursion guard.

## Materials and instances

- Standalone material: full definition. Instance: `parentId` + `overrides`; shading model comes from the
  parent; physical-only fields can be overridden only on a physical parent; a missing parent degrades to
  defaults with a diagnostic and never blocks a load. The dev API rejects an invalid parent
  (`INVALID_MATERIAL_PARENT`) and refreshes dependents' previews after a parent save.
- The runtime and the standalone player both receive the flattened effective definition. There is no THREE
  material cache: each placement still builds its own material (probe assignment writes `envMap` per mesh,
  so sharing one object is unsafe). Instances save authoring time, not draw calls.
- Selected Surface edits on a shared material create an instance that overrides only what changed.

## Reflection paths

- **Planar Reflector.** Fields: Enabled, Target, Surface, Mix, Resolution, Update every N frames, Cull
  distance. Old Reflective + Planar Mix surfaces convert on load to flagged actors (status message, Undo
  reverts; Level → Convert Reflective Floors to Planar Reflectors…). The level then stores
  `legacyPlanarMigrated`, so deleting those actors does not recreate them on the next load. Save once
  after the conversion for that to stick. Zero mix or disabled means no pass.
  Orthographic cameras skip it. Each reflector re-renders the scene once per camera pass, so it is the
  largest single cost where it is in view. Editor helpers stay out of that pass. NpcCharacter edit
  previews stay in it, so characters show in the floor reflection while editing. A reflection only
  redraws in a normal pass: the atmosphere depth pass and SSR's normal and mask passes draw substitute
  materials, and the reflector keeps its last image during them. A new scene pass that swaps materials
  must set `scene.overrideMaterial` or replace the mesh's material, as those do.
- **Light probe (World Settings).** Baked from the environment's cube PMREM when the environment image
  changes, not on other world edits; intensity applies to the existing probe. Cost note:
  `docs/perf/light-probe-bake.md`.
- **Grounded skybox (World Settings).** Samples the flat panorama the background shows (with Sky offset
  and fades), not the cube lighting map.
- **Probes.** Assigned to meshes by influence; the nearest wins, no blending. Assignment is cached rather
  than re-traversed each tick. Realtime probes share one capture budget per tick, set by the preset.
- **SSR.** A receiver mesh must have roughness at or below `maxRoughness` on every material slot; the
  reflection fades toward the gate and at screen edges, with a NaN guard in the blur. Resolution scale comes
  from the preset.
- **Environment reflection** is whatever the HDRI / sky or the nearest probe supplies, scaled by Env Map
  Intensity. A level with no environment and no probe has nothing for the material to reflect.

## Quality presets

| Budget | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Pixel ratio cap | 1 | 1.5 | 2 | 3 |
| Shadow map max (px) | 512 | 1024 | 4096 | 8192 |
| Planar reflectors | 0 | 2 | 3 | 6 |
| Planar texture max (px) | 256 | 512 | 512 | 1024 |
| Planar redraw every N frames (minimum) | 4 | 2 | 1 | 1 |
| SSR resolution scale | off | 0.5 | 1 | 1 |
| Realtime probe captures per tick (0 = realtime probes capture once) | 0 | 1 | 1 | 1 |
| MSAA max | 0 | 2 | 8 | 8 |
| Volumetric shaft steps max | 8 | 12 | 16 | 16 |

High equals the budget Play had before presets existed; Ultra equals the old editor budget. The editor
viewport uses Ultra, Play and the player use High, unless the player gets `?quality=`, Game Settings →
Default Quality, or the editor's Preview quality. The runtime takes the lower of the authored value and the
preset's cap. Low and Medium numbers are estimates until measured on the reference hardware (open decision).

## Shadows

Three.js redraws shadow maps inside every `renderer.render` call. A frame with the composer, SSR and planar
reflectors makes about 16 of them, so `shadowFrameGate.js` lets only the first real update in a frame run.
`shadowSignature.js` then skips it when the lights and visible shadow casters are unchanged since the last
frame. An empty light list does not count as that frame update, and a missing shadow map is never treated
as unchanged, so Play/Stop can allocate maps again.
Skinned, batched and morphing casters count as dynamic, so a scene with a moving character redraws
every frame. Do not set `shadowMap.needsUpdate` unconditionally: a forced update always draws and would
defeat the cache.

Directional shadow cameras sit on the light and look at a target about 1 m along the aim. The authored
near plane and size are a minimum: `directionalShadowFit.js` expands the live frustum each frame so every
shadow caster and receiver stays inside it. Without that fit, a sun placed beside a room can leave part of
the floor outside the shadow map, and a roof no longer darkens the interior. Sky-sized meshes are ignored.
Authored shadow fields are not rewritten.

## Measuring

- `src/runtime/renderStats.js` and `src/dev/renderBaselineRunner.js`: CPU render ms, GPU ms (indicative),
  draw calls, triangles, programs, render-target MB, per scenario. CPU render ms is the primary number on a
  display-bound machine. Results and method: `docs/perf/`.
- `window.__bloodboundViewport.measureGpuSnapshot` (editor) and `window.__bbPlayer` (player) feed the same
  runner.
- Acceptance level: `acceptance-rendering` (`docs/ACCEPTANCE_RENDERING.md`).

## Sky offset

World Settings Sky offset (`scene.skyboxSkyOffset`) shifts the image sky in V and keeps the horizon level. Top fade (`scene.skyboxTopFade`) and Bottom fade (`scene.skyboxBottomFade`) set how far the displayed panorama fades at the zenith and the nadir, toward the sky colour on the ring inside that cap. Top fade defaults to 0.32. Bottom fade defaults to 0. 0 leaves that pole unfaded. With Sky offset 0 and both fades 0, the level draws the same panorama Sky Works draws. A fade or Sky offset shares one panorama bake when the offset, a fade, or the loaded image changes, and only while the background mode shows the panorama. Each fade stops at 0.5. The offset stops at ±1800, where the visible shift stops. Lighting stays on the unshifted PMREM. Objects offset (`scene.skyboxOffset`) stays a world-Y move for sky-scene objects and the cloud sphere. Cost note: `docs/perf/sky-offset.md`.

## Sky clouds

A Skybox may name a cloud texture. The runtime draws one transparent sphere after the sky image and before sky-scene buildings, including when the Skybox has no sky scene. The sphere uses the same world look as the sky camera, follows level yaw and Objects offset, and scrolls the texture UVs each frame. The texture repeat follows the image aspect so a 2:1 cloud map wraps once around the sphere and keeps its proportions. Cloud alpha fades to clear at the top and bottom poles, so the equirectangular pinch is hidden and the sky image shows through. It tests depth and does not write depth, so ground, buildings, and sky-scene meshes stay in front. There is no extra render target. Orthographic panes hide the sphere, same as the sky. Sky Works look preview and sky-scene preview draw the same sphere, scaled down so it stays inside those shorter camera far planes. Cost note: `docs/perf/sky-cloud-sphere.md`.

## Rules for new rendering work

1. A material describes appearance. If a feature needs its own pass, it is an actor or a World Settings
   option with a budget in the quality preset, not a material flag.
2. Anything that costs per frame needs a preset budget and a number in `docs/perf/` showing why.
3. Saved data stays engine-neutral (describe what a thing is, not how Three.js draws it). Existing
   Three.js-flavored fields are known exceptions; do not add more without approval.
4. Preview canvases use the shared preview defaults; do not give a new canvas its own exposure.
5. Anything the game needs at play time must work in `player.html`, not only in editor Play.
6. Do not call `shadowMap.needsUpdate = true` per frame or add shadow-casting objects that mutate every
   frame without need; both defeat the static shadow cache.
7. First-person weapon visuals stay on camera layer 3. After the world or composer draw, `SceneView`
   clears depth and draws that layer with the Play camera. Weapon materials keep depth testing. Cost
   note: `docs/perf/first-person-weapon-overlay.md`.
   The muzzle flash draws on the same layer. Its one shadowless point light stays on the camera at zero
   intensity between shots, so firing does not recompile lit materials. See `docs/perf/muzzle-flash.md`.

## Known gaps

- Reference minimum hardware is undecided, so Low and Medium budgets are unmeasured estimates.
- Usage counts for a material across levels, prefabs and static mesh overrides do not exist yet.
- SSR still costs extra scene renders (beauty reuse was measured as not worth it, see `docs/perf/`).
- No cascaded shadows and no per-light shadow budget beyond the shadow map size cap.
- Probes do not blend; the nearest one wins.
- Visual comparison on real hardware and hand checks of the editor flows are done by the designer.
