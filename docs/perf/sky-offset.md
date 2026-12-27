# Sky offset

Date: 2026-12-27

Sky offset shifts the image sky in V so the horizon stays level. Objects offset stays a world-Y move for sky-scene objects and the cloud sphere. Top fade and Bottom fade set how far the displayed panorama fades at the zenith and the nadir, toward the sky colour on the ring inside that cap.

- Image sky with Background mode Environment: one bake copies the panorama into a render target at the source size (typically the sky image width × height), applies any Sky offset, and applies Top fade and Bottom fade. Top fade defaults to 0.32. Bottom fade defaults to 0. Each fade stops at 0.5. The bake runs when the shift, a fade, or the loaded image changes, not every frame. Sky offset 0 with both fades at 0 skips the bake and shows the loaded panorama. Other background modes skip the bake and free the target.
- The image stops moving at ±1800 eu (0.45 V × 4000 eu). World Settings stops there; larger saved values share the ±1800 bake.
- One bake material and quad are kept until the environment controller is disposed. Each new shift still allocates a new target, and frees the old one.
- Lighting stays on the unshifted PMREM.
- Quality presets do not add a separate sky-offset budget. The fade is part of that same bake.

## Sharp sky background memory

This applies with Background mode Environment and Background Blurriness 0, with or without a Sky offset. Three.js draws an equirect background through a cube map that it builds with each face as tall as the source image (6 × height × height texels). No quality preset caps it.

Estimates from texel counts, **not measured**. LDR is 4 bytes per texel, HDR half float 8. MiB = 1,048,576 bytes.

| Source image | Cube faces | Cube, LDR | Cube, HDR | 2D copy, LDR / HDR |
| --- | --- | --- | --- | --- |
| 1024 × 512 | 512 | 6 | 12 | 2 / 4 |
| 2048 × 1024 | 1024 | 24 | 48 | 8 / 16 |
| 4096 × 2048 | 2048 | 96 | 192 | 32 / 64 |
| 8192 × 4096 | 4096 | 384 | 768 | 128 / 256 |

(Cube and 2D copy columns in MiB.)

- Mipmaps, where the loaded texture has them (the PNG/JPG loader's default), add about a third.
- An image sky adds the bake target (the 2D copy size) and its own cube map (the cube size). The unfaded image is still loaded for lighting.
- With Background Blurriness above 0, Three.js draws the background from a prefiltered (PMREM) copy instead of this cube map.

This is a design note, not a measured GPU capture.
