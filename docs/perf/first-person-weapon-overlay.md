# First-person weapon overlay

Date: 2026-12-29

The first-person weapon is drawn after the world or composer pass so walls cannot cut through it.

- Extra draw: one `renderer.render` of the weapon-layer meshes with the Play camera. Weapon materials keep their authored lighting and depth testing.
- Extra memory: none. No render target.
- Per frame: `clearDepth`, a short light-layer stamp, then the weapon draw. Shadow maps are not updated again.
- Quality presets do not gate the overlay. Skipping it would restore wall clipping.
- The Prefab Editor First Person preview may add one more draw of the visible gizmo so handles stay on top of the weapon.

This is a design note, not a measured GPU capture. The extra work is the weapon mesh count already used in the world pass, now submitted a second time after the level.
