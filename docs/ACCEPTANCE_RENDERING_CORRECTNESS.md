# Acceptance: light probe, planar reflections, grounded skybox

Audit Batch 5 (findings #16–18), 2027-01-01. No new settings and no saved-data changes. Automated cover:
`lightProbeAndGroundedSkybox.test.js`, `planarFloorReflector.test.js`.

## Behaviour

| Area | Expected |
| --- | --- |
| Light probe | Bakes when the environment image changes or the probe is switched on. Moving actors, fog and other world edits do not rebake. Intensity changes apply at once. Switching it off during a bake leaves no probe. |
| Planar reflection | The reflection always shows the scene, never the atmosphere depth image or an SSR mask, at every preset and any Update Interval. Low has no planar reflectors. |
| Grounded skybox | Shows the environment panorama projected onto the ground, matching the background's Sky offset and fades. No WebGL error. |

## Verified in hardware WebGL (2027-01-01)

| Check | Result |
| --- | --- |
| `test-room` reflection, player, Medium / High / High interval 3 / Ultra interval 3 | 31 of 31 shown frames hold the same, correct image. Without the fix: 16 of 31 wrong at Medium, 21 of 31 at High interval 3. |
| Same, editor viewport, Medium / High / Ultra / Medium and Ultra interval 3 | 21 of 21 correct. Low has no planar reflector. |
| `acceptance-world-settings`, player, all four presets | Grounded skybox draws the panorama, no WebGL error, one probe. |
| Fog, background intensity and probe intensity edits (player); repeated world syncs (editor) | No rebake. A new environment image bakes once. |
| Probe switched off during a bake | No probe left behind. |
| `acceptance-rendering`, player, all four presets | No WebGL error or console message; composer, SSR and planar match the preset. |

## Manual check

| # | Step | Expected |
| --- | --- | --- |
| 1 | `player.html?level=test-room&quality=medium`, look at the reflective floor | Reflection is steady, with no white depth image or flat mask flashing |
| 2 | Same at High with the Planar Reflector's Update Interval set to 3 | Same |
| 3 | `player.html?level=acceptance-world-settings` | Grounded skybox draws; no `GL_INVALID_OPERATION` in the console |
| 4 | Editor: World Settings → enable Light Probe, then move an actor and change fog | Lighting does not hitch after each edit |

## Level differences

`acceptance-world-settings` and the `world-environment` tutorial level have the grounded skybox on. Before
this change it drew with whatever texture the GPU had bound last, so they may look different now.

## Not covered

The probe ignores `environmentRotation`. The grounded skybox ignores background rotation and intensity.
Both predate this change.
