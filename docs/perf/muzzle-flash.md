# Muzzle flash and flash light

Date: 2026-12-30

- One reused particle effect per equipped weapon. It follows the quality preset's `particleMax` and `particleEmitterMax`, and is simulated and drawn only while a shot's effect is alive.
- One point light without shadows, present only when the weapon sets a brightness above 0. It stays in the scene at zero intensity between shots and while holstered, because changing the light count recompiles lit materials. There is no separate preset switch for this single light.

Measured in `player.html?level=combat-test-room` on the development machine, High preset, 1600×1339, median of 60 synchronous frames:

| Case | Frame ms |
| --- | --- |
| No flash light | 7.2 |
| Flash light idle | 7.3 |
| Flashing every frame | 7.5 |

The first shot compiled one particle shader and took 16 ms.
