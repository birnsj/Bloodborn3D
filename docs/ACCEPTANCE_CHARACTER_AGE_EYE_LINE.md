# Acceptance — Character Age eye-line preview

## Goal

Meshy, Tripo, and Tripo Studio Character results show the mesh at **Age** stature so eyes sit on the matching measuring-rig eye mark (Adult / Teenager / Child). Height (m) uses the same Edit → Settings eye overrides as the marks.

## Contract

- Marks = **eye** heights (Settings).
- Height (m) / Import bake = **standing stature** = eye ÷ `(1.6/1.75)`.
- Results preview `fitStandingHeightMeters` uniform-scales AABB height to that stature (same as Import / Tripo bake).

## Verify

1. Edit → Settings → Character heights: note Child eye meters.
2. AI Assets → Meshy / Tripo / Tripo Studio, Category **Character**, Age **Child**.
3. Height (m) ≈ stature from that Child eye (e.g. eye 1.20 → 1.312).
4. After Generate, Result Preview: character crown near stature; eyes near the pink Child mark for human-proportion meshes.
5. Change Age to Adult / Teenager: preview re-fits; eyes track the matching mark.

## Automated

- `characterHeightPresets.test.js` — Settings stature helper + Results wire `fitStandingHeightMeters`
- `characterPreviewOverlays.test.js` — `scaleObjectToStandingHeight` to Child stature
