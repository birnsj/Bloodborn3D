# Acceptance — Player death and encounter restart

Date: 2026-12-31

When enabled Player Health reaches zero through damage, Play and `player.html` enter a dead state. Checkpoints, a respawn framework, death animations, and a health HUD stay later.

## Play

- Enabled Player Health at 0 shows **You Died — Press Enter to Restart**.
- Movement, look, fire, reload, holster, aim, and **Reset NPCs** stop. Enemy approach and fire pause.
- Held keys and queued jump / reload / holster / aim clear on death.
- **Enter** restarts the encounter from the original Play-start snapshot. Player and Enemy Health, positions, weapons, and physics restore. The session stays in Play.
- Restart does not recapture the snapshot. A second Enter while restart is initializing is ignored.
- Previous-session Health and other async Play loads cannot change the new session.
- **Stop** still returns to edit, restores the authored world, and keeps unsaved editor work.

Levels without enabled Player Health do not enter this death state.

## Checks

Automated: `playDeathOverlay`, `playDeathRestart`, `gameRuntimeLifecycle`, `playHealth`.

Browser-checked 2026-12-31: editor Play on `combat-test-room` ran three death / restart cycles. Each death showed **You Died — Press Enter to Restart**, froze movement, kept 22 actors and the Play-start snapshot, and Enter restored Player Health 100, two Enemies, three physics pawns, and WASD. A temporary Crate X edit stayed unsaved through Play, death, restart, and Stop; Undo restored it. `player.html?level=combat-test-room` repeated three overlay / freeze / Enter cycles with Health 100, two Enemies at 100, spawn restore, and movement after restart. The verification Crate edit was undone and the level was not saved.
