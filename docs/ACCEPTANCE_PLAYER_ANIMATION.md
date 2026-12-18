# Player Character locomotion animation (2026-12-18)

Play shows movement clips on the player Character mesh in third-person and isometric. First person still hides the body mesh. The feature reuses the NPC clip path (`animationDocToThreeClip` → one `THREE.AnimationMixer`); it does not add a second animation framework, does not change movement / camera / collision authority, and does not apply root motion.

## Authoring

On a Character document, optional and sparse:

```json
"settings": {
  "defaultClip": null,
  "locomotion": {
    "idleAnimationId": "anim_…",
    "walkAnimationId": "anim_…",
    "runAnimationId": "anim_…",
    "jumpAnimationId": "anim_…",
    "fallAnimationId": "anim_…",
    "landAnimationId": "anim_…",
    "runSpeedThreshold": 3,
    "blendSeconds": 0.2,
    "playbackSpeed": 1
  }
}
```

Every key is optional. Documents without `locomotion` keep their previous shape. Bind the Character on the level's Player Start (`characterId`) and use a third-person or isometric controller (Character `play.controller` or the level's Play settings). There is no Characters-workspace UI for these fields yet: edit the Character JSON (or a future editor panel).

## Runtime behaviour

| Condition | Result |
|---|---|
| No Character / no mesh / first person | Static capsule / hidden body (unchanged) |
| Character with mesh, no `locomotion` | Static mesh pose (unchanged) |
| Missing clip or incompatible rig | That state is skipped; a diagnostic is logged; neighbouring states may stand in |
| No clip for the current state | Bind pose (not a frozen mid-stride) |
| Measured speed &lt; 0.15 m/s | idle |
| Speed ≥ `runSpeedThreshold` (default 3 m/s) | run; otherwise walk |
| Off ground (after a short delay) | jump (if rising after a jump) or fall |
| Landing with a land clip | land once, then the ground state |

State is chosen from **measured** physics velocity and groundedness, never from input, so the pose agrees with what physics did. `suspend()` / `resume()` exist for a future ragdoll hand-off; the player has no ragdoll trigger today (NPC ragdoll is unchanged).

## Verification performed (software WebGL)

`node scripts/verify-player-animation.mjs` temporarily binds the lighthouse-keeper Character (existing run / jump clips) to `ragdoll-test-room` in third person, runs the standalone player, then restores every patched file:

- Dev player: idle → run (hold W) → idle; NPCs present; NPC ragdoll + reset; Play session dispose clears the animator; no console / network errors.
- Packaged player (`--package dist-game`): same checks after `npm run build`, and the package ships the Character plus the locomotion clips.
- Levels without a player Character (`test-room`, default `ragdoll-test-room`) still package and boot (`npm run package:verify`).

Unit tests: `src/tests/playerLocomotionAnimation.test.js` (settings, state rule, dependency tracking, mixer, rig match, suspend, dispose hygiene).

## Not done / manual

- Characters workspace UI for locomotion slots.
- Player ragdoll (only `suspend()` is wired for a future hand-off).
- Hardware GPU look / feel; editor Play click-through with a permanently authored third-person Character.
- Dedicated idle / walk clips in the library (the automated check reused the run clip as idle).
