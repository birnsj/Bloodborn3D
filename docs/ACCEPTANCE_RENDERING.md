# Acceptance: Rendering (stabilization, Phase 6)

**Level:** `public/assets/Engine Content/Levels/acceptance-rendering.json` (open it as `acceptance-rendering`).
**Player:** `/player.html?level=acceptance-rendering` (add `&quality=low|medium|high|ultra`).
**Generator:** `node scripts/gen-rendering-acceptance-level.mjs` (dev server running; also creates the
materials through the dev asset API; `--level-only` and `--materials-only` split it). Ids are fixed, so a
re-run gives a stable diff.
**Design:** [`RENDERING_ARCHITECTURE.md`](./RENDERING_ARCHITECTURE.md). **Tests:**
`src/tests/renderingAcceptanceLevel.test.js`.

## What is in the level

| Group | Contents |
| --- | --- |
| Room | Matte stone rear floor, polished front floor, three walls, open top (the HDRI shows through). |
| Material row (left to right, on plinths) | Matte stone (`mat_batch2_standard`), polished wood (`mat_render_wood_polished`, the parent), wood satin (instance, roughness 0.55), wood dark lacquer (instance, base colour and roughness), rough metal (`mat_render_metal_rough`), polished metal (`mat_batch2_metal`), glossy marble (`mat_render_marble_glossy`), glass (`mat_batch2_glass`, physical transmission). |
| Reflections | Polished floor with one explicit **Planar Reflector** (parented under the floor, face `py`, mix 0.5); one **Mirror** on the left wall; two **Reflection Probes** (`once`) in the room; **SSR** on (`maxRoughness` 0.28). |
| Environment | Studio HDRI `tex_batch1_studio` as environment and background; ACES, exposure 1. |
| Lights | Directional sun (shadowed, 2048), point (shadowed, 1024), spot (shadowed, 1024), rect-area softbox, hemisphere fill, ambient actor. |
| Characters | Two static character meshes (`mesh_c34066cb0284`, `mesh_34f557c0b8ee`) in front of the polished floor. The **moving** subject is the player pawn in Play: there is no authored mover component, and the Characters workspace has no runtime yet. |
| Camera bookmarks | 1 overview, 2 material row close-up, 3 polished floor oblique, 4 mirror, 5 characters on the floor (positions in metres). |

New materials are in `Engine Content/Materials`: `mat_render_wood_polished`, `mat_render_wood_satin`,
`mat_render_wood_dark`, `mat_render_metal_rough`, `mat_render_marble_glossy`, `mat_render_floor_polished`.
There is no marble texture in the project, so the marble is a flat glossy white.

## Checked automatically

- `renderingAcceptanceLevel.test.js`: the level loads through `deserializeLevel`, has one light of each type
  (sun, point and spot cast shadows), two `once` probes, one Mirror, one Planar Reflector bound to `py` and
  parented under the polished floor, the studio HDRI and SSR on, five camera bookmarks; every material,
  mesh and texture it references exists; both instances resolve against a standalone parent with their
  overrides applied.
- Browser (player, dev server, 2026-12-13): the level loads and renders at all four presets. Low has no planar reflector, no SSR and no composer; Medium, High and Ultra have one active planar reflector with SSR and the composer on; two probes are present at every preset. Console output was not captured, so "no errors" is a manual check.

## Performance per preset (player, `?quality=`, browser window 1073 x 893, device pixel ratio 1.5, RTX 5070 Ti Laptop, 3 runs of the shared baseline runner)

CPU render ms is the primary number (the display caps the frame at about 5.5 ms; GPU ms is indicative).

| Preset | CPU render ms | GPU ms | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- |
| Low | 0.40 | 0.25 | 73 | 12,048 | 13 | 14.0 |
| Medium | 2.25 | 1.61 | 364 | 72,284 | 18 | 175.6 |
| High | 3.30 | 1.67 | 482 | 96,374 | 18 | 224.9 |
| Ultra | 3.30 | 1.66 | 482 | 96,374 | 18 | 230.4 |

Low renders at pixel ratio 1; the others at 1.5 (the screen's 1.5, below every cap). High and Ultra match
in CPU time and draw calls because the level has one planar reflector, which both presets draw every frame;
they differ in shadow map and reflector texture size, which shows in render-target memory. Medium redraws the
reflector every second frame and halves the SSR resolution, which is where its CPU saving comes from. This is
the development machine, not the (undecided) reference hardware, and the window is not the 1920 x 1080 target
in the runner's note, so compare only against runs under the same conditions.

## Manual checks (designer)

| # | Check | Expected |
| --- | --- | --- |
| 1 | Open the level in the editor; press bookmarks 1 to 5 | Each view frames what the table says. |
| 2 | Select the two wood instances in the Material Editor | Overrides list shows `roughness` (satin) and `baseColor`, `roughness` (dark); everything else follows the parent. Change the parent's base colour map or metalness: both instances follow; overridden fields do not. |
| 3 | Reset one override, Undo, Redo, save, reload | The instance returns to the parent value and the edits survive a reload. |
| 4 | Reflection independence | Set the polished floor's Env Map Intensity to 0: the planar reflection stays. Disable the Planar Reflector actor: the floor keeps only SSR/environment. Neither toggle changes the spheres. |
| 5 | Delete the polished floor | The Planar Reflector disappears with it; Undo brings both back. |
| 6 | Press Play, walk through the room, watch the shadows and reflections follow you | Floor shows the player and characters; shadows stay correct while moving. |
| 7 | Compare the editor viewport with `/player.html?level=acceptance-rendering` at High | Same look (editor uses Ultra by default, so set Preview quality to High to compare). |
| 8 | Step through Low, Medium, High, Ultra (`?quality=`) | Low drops the planar floor and SSR; Medium halves reflector redraws and SSR resolution. No errors in the console. |
| 9 | Move between this level and another and back | No growth in GPU memory (existing C5 lifecycle harness). |
