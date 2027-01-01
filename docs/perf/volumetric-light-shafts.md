# Volumetric light shafts

Date: 2027-01-01

Measured in the editor on `gameplay-test` with Volumetric on, Light shafts as listed, Volume density 0.3, Volume extent 12 m, God Rays still on, single perspective pane, Quality Auto (Ultra while editing). Canvas 1251 × 1069 at pixel ratio 1.5. GPU: NVIDIA GeForce RTX 5070 Ti Laptop. CPU is time inside `renderer.render`. GPU is `EXT_disjoint_timer_query_webgl2`. Each scenario used 24 warmup frames and 60 samples. No stalls.

| Scenario | CPU median / p95 (ms) | GPU median / p95 (ms) | Frame interval median (ms) |
| --- | --- | --- | --- |
| Shafts off, 8 steps | 9.8 / 11.2 | 10.345 / 11.854 | 12.4 |
| Shafts on, 8 steps | 9.8 / 10.7 | 10.287 / 11.195 | 12.4 |
| Shafts on, 12 steps | 9.6 / 10.2 | 10.334 / 11.539 | 12.3 |
| Shafts on, 16 steps | 9.5 / 10.6 | 10.448 / 11.725 | 12.75 |

On this GPU and canvas the shaft march did not move median GPU or CPU time outside the run-to-run spread. 16 steps was the slowest GPU median, by 0.16 ms versus shafts off. The volume already raymarches when Volumetric is on; shafts add one shadow-map sample per step.

These numbers are one machine, not a minimum-GPU budget. Quality presets still cap Volume Steps while shafts are on: Low 8, Medium 12, High 16, Ultra 16.
