# Acceptance: Volumetric light shafts

Date: 2027-01-01

Shadow-aware sun scattering inside existing Volumetric Fog. God Rays stay the screen-space look-at-sun effect.

## Designer workflow

1. World Settings → Fog → turn **Volumetric** on.
2. Turn **Light shafts** on. **Shaft intensity** defaults to 1 (range 0–4).
3. **Volume steps** (8 / 12 / 16) sets shaft quality. Quality presets can lower that cap while shafts are on.
4. The intended sun is the God Rays directional when that light casts shadows, otherwise the first shadow-casting Directional Sun. Editor fill lights are skipped.
5. World Settings AI Authoring writes `scene.fog.volumetricLight` and `scene.fog.volumetricLightIntensity`. God rays stay `post.effects.godRays`.

Defaults: shafts off, intensity 1. Older levels without those fields keep the previous look.

## Checks on gameplay-test (unsaved)

Live fog: Volumetric on, Light shafts on, intensity 1, density 0.3, extent 12 m, steps 8. Show Fog on. Sun shadow map present.

| Check | Result |
| --- | --- |
| Start room looking at the ceiling opening | Shafts on raised sampled luma from 73.7 to 177.4. |
| Sun off-screen (look dot −0.61) | Horizontal haze on the back wall and floor. Luma 28.4 → 101.1. |
| West hall | Nearby walls stayed dark. Luma 28.2 → 25.7. |
| Central look-across | Opening and nearby volume brightened. Luma 52.9 → 116.7. |
| Editor Play | Volume sat at the pawn camera world position (−23.5, 1.8, 27). Start-room haze visible. Shafts and shadow bind stayed on. |
| Stop | After one frame the sun map returned and shafts rebound. |
| `player.html?level=gameplay-test` | Saved level still has shafts off. Live shafts on: volume at the same start camera, haze visible. Mean luma 38.2 saved, 42.3 volume only, 80.0 shafts on. |

`gameplay-test` was not saved.

## Visual limits

- The volume is camera-local, 12 m on this check.
- Dither reads as a fine diagonal mesh.
- 8–12 steps and a 1024 sun map covering the level make beams soft.
- Intensity 4 with density 0.8 washed the editor view in an earlier check.
- Closed rooms stay dark.
- VSM shadows leave shafts unbound.
