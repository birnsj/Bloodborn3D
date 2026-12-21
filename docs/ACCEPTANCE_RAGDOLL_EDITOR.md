# Acceptance — Visual Ragdoll Editor (Characters)

**Date:** 2026-12-21  
**Scope:** Characters workspace — **Edit ragdoll** fine-tune in the Ragdoll inspector, using the main character preview for joint picking, bend arcs, and collision helpers.

## Done when

1. **Edit ragdoll** sits directly under **Test ragdoll** in Characters → Ragdoll; `aria-pressed` when joint-edit mode is on. No separate Ragdoll Editor window.
2. While Edit is on, the Ragdoll inspector shows Height / Build / Weight, the joint list, Bend min/max (degrees), Reset joint, and overlap status.
3. Main preview while Edit is open: hover/click a bone selects a joint; cyan limit arc shows the merged hinge range (no limp on click). Standing/live collision helpers show on the main display when editing or **Show collision** is on. Intersecting capsules tint red (skips jointed links and same-side stacks). Aim mode stays separate (closing Edit when Aim starts and vice versa).
4. Default preset and `DEFAULT_CHARACTER_RAGDOLL` use the play-tested limp: Force **0.68**, aim **forward**, target **hips**, linear damping **0.45**, angular damping **1.55**, floor friction **1.05**, body friction **0.95**, settle **2.75 s**. Existing saved characters keep their current ragdoll blocks until Default / Reset defaults is applied, except hands: saved `includeHands: false` is ignored and wrists always simulate with the arms. Heavy / Light / Stiff / Dramatic knockback keep their previous distinctive values.
5. `character.ragdoll.bodyPresets` + `jointOverrides` normalize without a schemaVersion bump; applying dropdowns writes derived scales / stature and does not wipe joint overrides.
6. Runtime merge via `resolveRagdollLinkTemplate`; `ragdollSettingsKey` fingerprints overrides so Test rebuilds when limits change. Play NPC inherits via `characterDoc.ragdoll`. Play HUD Force stays **0.68** and still overrides a character’s Force with the slider.

## Manual check

1. Characters → pick a skeletal character → **Edit ragdoll**.
2. Confirm the main preview shows collision helpers; click a bone and see the cyan arc.
3. Raise Build to Stocky/Bulky; overlap status may increase; red capsules mark intersecting parts.
4. Choose **Default** in the preset dropdown; Force reads 0.68, aim forward, target hips.
5. **Test ragdoll** → Apply; status switches to Live limp and helpers follow the fall. Hand capsules stay on, and the wrists follow the fall instead of riding bind-pose paddles. Hands fall beside the body instead of crossing on the chest. A bind / T-pose death does not hold the arms out stiff.
6. Set Height / Build / Weight; save/reload character restores dropdown ids.
7. Click left knee → tighten Bend max → Apply → knee stops earlier; Reset joint restores defaults.

## Out of scope

- A separate ragdoll viewport, spherical joint cones, weapons, health UI.
- Rewriting saved character JSON when Default changes.

## Automated

- `characterSchema` — bodyPresets / jointOverrides normalize; Default Force 0.68 / forward / hips / settle 2.75; saved `includeHands: false` still normalizes to hands on  
- `previewRagdollSimulation` — Test limp keeps `leftHand` / `rightHand` bodies even when settings ask to omit hands  
- `ragdollPresets` — builtin Default matches schema; other builtins stay pinned  
- `ragdollBodyPresets` — patch / apply; adult average damping matches Default  
- `ragdollHumanTemplate` — resolve merge + settings key fingerprint + shared left/right hinge axes + pose-aware shoulder drop  
- `ragdollKneeFlexion` — lighthouse limp knees stay open instead of folding shut  
- `ragdollShoulderDrop` — lighthouse bind and jumping-jack deaths keep the forearms uncrossed and the settled hands on their own sides; bind settle span stays under 0.95  
- `capsuleIntersection` — segment distance + overlap pairs  
- `ragdollEditorPanel` — panel fine-tune wiring; main preview helpers while editing  
