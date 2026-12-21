# Acceptance — Visual Ragdoll Editor (Characters)

**Date:** 2026-12-16  
**Scope:** Characters workspace — **Edit ragdoll** float for Height / Build / Weight, per-joint bend limits, and an in-window multi-angle collision display with overlap highlights.

## Done when

1. **Edit ragdoll** sits directly under **Test ragdoll** in Characters → Ragdoll; `aria-pressed` when the float is open.
2. Float title **Ragdoll Editor** with a Material Editor–style layout:
   - **Left viewport** — collision canvas (no skybox); **Front · Side · Back · Top** snap buttons; **Shade** dropdown; **Floor** checkbox (ground/grid); no white collision-floor slab; orbit / zoom / pan; overlap status under the canvas
   - **Right sidebar** — body summary toolbar + Height / Build / Weight, joint list, Bend min/max (degrees), Reset joint
3. Preview while Edit is open: hover/click a bone selects a joint; cyan limit arc shows the merged hinge range (no limp on click). Aim mode stays separate (closing Edit when Aim starts and vice versa).
4. Display uses shared WebGL blit (no second context); standing collision helpers by default; live limp helpers while Apply/limp is active. Intersecting capsules tint red (skips jointed links and same-side stacks).
5. `character.ragdoll.bodyPresets` + `jointOverrides` normalize without a schemaVersion bump; applying dropdowns writes derived scales / stature and does not wipe joint overrides.
6. Runtime merge via `resolveRagdollLinkTemplate`; `ragdollSettingsKey` fingerprints overrides so Test rebuilds when limits change. Play NPC inherits via `characterDoc.ragdoll`.

## Manual check

1. Characters → pick a skeletal character → **Edit ragdoll**.
2. Confirm Display shows capsules; click Front / Side / Back / Top.
3. Raise Build to Stocky/Bulky; overlap status may increase; red capsules mark intersecting parts.
4. **Test ragdoll** → Apply; status switches to Live limp and helpers follow the fall.
5. Set Height / Build / Weight; save/reload character restores dropdown ids.
6. Click left knee → tighten Bend max → Apply → knee stops earlier; Reset joint restores defaults.

## Out of scope

- Free orbit inside the float, spherical joint cones, weapons, health UI.
- New top-bar workspace (float only).

## Automated

- `characterSchema` — bodyPresets / jointOverrides normalize  
- `ragdollBodyPresets` — patch / apply  
- `ragdollHumanTemplate` — resolve merge + settings key fingerprint + shared left/right hinge axes  
- `ragdollKneeFlexion` — lighthouse limp knees stay open instead of folding shut  
- `capsuleIntersection` — segment distance + overlap pairs  
- `ragdollEditorOrthoBlit` — angle presets  
