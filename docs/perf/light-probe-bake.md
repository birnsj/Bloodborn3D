# Light probe bake cost

Measured 2027-01-01 on the development PC (hardware WebGL, Chromium, editor viewport), with a 1K HDR
environment (`tex_batch1_studio`, 1024×512, PMREM cube 256). Numbers depend on the GPU.

| | Per bake |
| --- | --- |
| Start to probe ready | 97–111 ms |
| Main thread busy during that time | 86–102 ms |
| Longest single stall | 12–14 ms |

The bake reads six cube faces back to the CPU and projects them to spherical harmonics. It shows as a short
run of slow frames, not one freeze.

Before 2027-01-01 every world edit started a bake, including moving an actor. It now runs only when the
environment image changes or the probe is switched on. It is not a per-frame cost, so it has no quality
preset budget. A level without `lightProbeEnabled` never bakes.

The baked coefficients were compared with ones computed directly from the HDR: largest difference 0.0011.

Not handled: the probe ignores `environmentRotation`.
