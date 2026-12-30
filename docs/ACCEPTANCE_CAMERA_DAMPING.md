# Acceptance — editor Camera Damping

Edit → Settings → Camera → **Camera Damping** is the one coast setting for interactive editor 3D views. Default is 0.

## What to check

1. Camera Damping starts at 0. Appearance no longer has Preview view lag.
2. At 0, orbit and pan stop when the mouse stops. Zoom also stops with the wheel.
3. Raise Camera Damping. Orbit and pan keep moving briefly after release. Zoom still stops with the wheel.
4. Change the slider with several editor 3D views open. Those views pick up the new value without a reload.
5. Reload the editor. The saved Camera Damping value is still there.
6. Level Shift+middle-mouse pan still stops with the mouse. Play and `player.html` cameras are unchanged.

Covered by `orbitCameraDamping`, `editorCameraDampingSettings`, and `editorSettingsPrefs`.
