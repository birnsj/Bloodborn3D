# Preview host and closed-preview contexts

## What it is

`src/editor/preview/previewHost.js` owns the renderer lifecycle for the editor previews: create the renderer, keep
it sized, run the frame loop, and tear down in one order (stop, free what the preview `own`ed newest first, dispose
the renderer, remove its canvas, release the context).

Used by: Light Works, Sky Works, Textures, Visual FX, Asset Viewer mesh, material, Meshy / Tripo / Motion Shop model,
and Avatars pawn previews. A new preview should use it instead of creating its own `WebGLRenderer`.

Not used by: the Level viewports (`SceneView`) and the three thumbnail bakers.

## The leak it fixed

three.js hangs a `dispose` listener on every texture a renderer draws, and that listener holds the renderer. Cached
sky images are never disposed, so each closed Sky Works or Materials preview kept its WebGL context. Two changes:

- Each renderer draws its own copy of a cached sky image (`ownTextureCopy`, same pixels) and disposes it.
- A closed renderer whose canvas has left the page also gives its context back (`releaseDetachedContext`).

The second is a backstop for other cached assets (mesh and material textures). It frees the GPU context, not every
JavaScript object the cache still references.

## Automated

- `previewContextRelease` (host teardown order, context release, frame loop, sky copy disposal).
- `smoke:webgl` step `asset-editor-previews`: Light Works, Sky Works, Textures, Visual FX and Materials draw, then
  close, twice; closed contexts must not accumulate. Software WebGL only. Sky Works opens on its owned-map sky scene
  (`.bb-skybox-editor .bb-owned-map-viewport__host > canvas`); after **Done editing** the step waits for the look
  preview (`.bb-skybox-preview__host > canvas`).

## Manual (hardware GPU)

- [ ] Asset Viewer mesh preview: orbit, pivot drag, Generate Icon.
- [ ] Material preview: Generate Icon, then the preview keeps turning.
- [ ] Texture preview: WASD / drag pan, wheel zoom, reset.
- [ ] Light Works, Sky Works and Visual FX: picture, resize, close and reopen.
- [ ] Avatars, Motion Shop and Meshy / Tripo results: camera, animation, ragdoll, close and reopen.
