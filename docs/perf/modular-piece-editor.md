# Modular Piece Editor — performance (2026-12-24)

Dev machine (RTX 5070 Ti Laptop), dev server, Cursor browser in a background tab unless noted. Background tabs throttle
timers and frames, so treat UI timings as rough. These are not packaged-build or hardware frame-rate measurements.

## Window

| Measure | Result |
|---|---|
| One thumbnail (176 px, including pixel readback) | median 5.9 ms, p95 11 ms |
| Same before materials were kept between draws | median 22.1 ms, p95 33.5 ms |
| 100 rows, jump-scroll | median 16.1 ms, max 53.6 ms |
| 500 rows, jump-scroll (about 8 rows mounted) | median 34.6 ms, p90 49.1 ms, one outlier near 1 s |
| Saved draft size | 36 KB at 100 rows, 180 KB at 500 |
| Window open time | too noisy in a background tab to quote (19–1027 ms) |

## Export

100 pieces written by the real writer and server code into a temporary folder (Node, stub texture image, no thumbnail
bake): 927 ms. A real export adds texture drawing per new grid and one thumbnail bake per prefab.

## Level cost

Standalone player, temporary level with no shadow-casting lights:

| Pieces in view | Draw calls | Triangles |
|---|---|---|
| 1 | 1 | 12 |
| 201 | 201 | 29,062 |

Each piece has its own geometry and is one draw call; there is no instancing. From the code, not measured: the editor
adds one edge-line draw per piece, and each shadow-casting light adds one draw per caster. A level with many hundreds
of pieces would need instancing or merging, which has not been built.

## Grid texture memory

RGBA8 with mipmaps, one texture per distinct grid. Size is `max(spacing, 128) eu × texel density`.

| Spacing | 128 px/m | 256 px/m | 512 px/m | 1024 px/m | 2048 px/m |
|---|---|---|---|---|---|
| 8–128 eu | 164 px, 0.1 MB | 328 px, 0.5 MB | 655 px, 2.2 MB | 1311 px, 8.7 MB | 2621 px, 34.9 MB |
| 256 eu | 328 px, 0.5 MB | 655 px, 2.2 MB | 1311 px, 8.7 MB | 2621 px, 34.9 MB | 5243 px, 139.8 MB |

No quality-preset budget applies: a piece allocates no render pass and uses an ordinary lit material.
