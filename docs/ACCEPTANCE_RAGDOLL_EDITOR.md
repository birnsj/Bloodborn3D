# Acceptance — Visual Ragdoll Editor (Characters)

**Date:** 2026-12-16  
**Scope:** Characters workspace — **Edit ragdoll** float for Height / Build / Weight quick setup and per-joint bend limits. Limits and body presets save on the character document and drive Characters Test limp and Play NPC ragdoll.

## Done when

1. **Edit ragdoll** sits directly under **Test ragdoll** in Characters → Ragdoll; `aria-pressed` when the float is open.
2. Float title **Ragdoll Editor** with Height / Build / Weight dropdowns, one-line summary, joint list, Bend min/max (degrees), Reset joint.
3. Preview while Edit is open: hover/click a bone selects a joint; cyan limit arc shows the merged hinge range (no limp on click). Aim mode stays separate (closing Edit when Aim starts and vice versa).
4. `character.ragdoll.bodyPresets` + `jointOverrides` normalize without a schemaVersion bump; applying dropdowns writes derived scales / stature and does not wipe joint overrides.
5. Runtime merge via `resolveRagdollLinkTemplate`; `ragdollSettingsKey` fingerprints overrides so Test rebuilds when limits change. Play NPC inherits via `characterDoc.ragdoll`.

## Manual check

1. Characters → pick a skeletal character → **Edit ragdoll**.
2. Set Height / Build / Weight; confirm summary + Height (m) update; save/reload character restores dropdown ids.
3. Click left knee (or pick from list) → tighten Bend max → **Test ragdoll** → Apply → knee stops earlier.
4. Reset joint → default arc returns.
5. Optional: place an NPC of that character in Play / `ragdoll-test-room` and confirm shove respects the tighter knee.

## Out of scope

- Full visual body-part sculpt, spherical joint cones, weapons, health UI.
- New top-bar workspace (float only).

## Automated

- `characterSchema` — bodyPresets / jointOverrides normalize  
- `ragdollBodyPresets` — patch / apply  
- `ragdollHumanTemplate` — resolve merge + settings key fingerprint  
