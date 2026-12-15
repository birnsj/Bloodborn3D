# Acceptance — Tripo character import matches Meshy facing

**Date:** 2026-12-11  
**Scope:** Consolidate Tripo CLI + Tripo Studio MCP character GLB normalization onto the Meshy coordinate contract. No paid generation.

## Meshy reference (unchanged)

| Convention | Value |
| --- | --- |
| Up | +Y |
| Character front (Content / Results) | ±Z (A/T-pose arm span → wider AABB on **X**) |
| Pivot | Bottom-center at origin (feet on y = 0) |
| Units | Meters in GLB; 100 editor units = 1 m at runtime |
| Play / Controllers preview | Shared `orientCharacterMeshForPlay` (+180° Y) so +Z assets face Play −Z |

Meshy import still uses `normalizeMeshyImportGlb` with **no** yaw. Do not change Meshy behavior.

## Root cause

1. **Competing Tripo facing recipes** — v1–v10 sidecar history plus duplicated yaw math in CLI ensure, MCP ensure, Import APIs, and Results preview.
2. **Non-idempotent scale** — re-running force-human-scale on an already-wrapped skinned GLB nested another `bbImportScale`, doubling height (e.g. ~1.75 m → ~3.24 m) and compounding with an extra −90° on an inner wrapper.
3. **CLI recover asymmetry** — generate normalized rig/retarget; CLI recover only ran for `asset_category === 'character'`.

## Corrections removed / consolidated

- Removed parallel yaw if/else trees from `tripoApi` / `tripoMcpApi` / Results / session ensure paths.
- Single residual formula: `resolveTripoCharacterYawRadians` in `src/providers/tripo/tripoModels.js`.
- Single bake entry: `bakeTripoCharacterGlb` in `src/dev/mesh/tripoCharacterNormalize.js` (CLI + Studio MCP).
- Preview yaw is residual-only (0 when sidecar version is current) — not a second authority.

## Final normalization

1. Collapse nested **pure-scale** `bbImportScale` parents (preserve yawed wrappers).
2. Bottom-center pivot.
3. Force human / Age height via **one** import wrapper (multiply existing wrapper scale; do not nest).
4. Apply residual +Y yaw only (`−π/2` on first bake; `0` when `meshyFacingYawVersion >= 10`).
5. **Skip residual** when the input AABB is already Meshy-facing (wider **X**): residual `−π/2` + footprint self-heal would otherwise net **180°** on fixtures / exports that are already correct (Studio goblin seed, 2026-12-15).
6. **Footprint self-heal:** if AABB is still wider on **Z** (still ±X facing) after the residual — e.g. a false-current sidecar that only got height scale — apply `−π/2` once more.
7. Re-pivot. Mark sidecar `meshyFacingYawVersion = 10`.

Idempotent: re-bake / re-import / reopen with a current sidecar and a Meshy footprint (wider X) does not re-yaw or nest wrappers.

## Visual comparison

CPU orthographic point clouds (no WebGL credits): `docs/screenshots/tripo-meshy-facing/index.html`  
Assets: Meshy `mesh_c34066cb0284`, Tripo seed `mesh_ea991b1482f2`, Tripo-Rig `mesh_adb37a5ca4b7`.  
All three: feet at y≈0, wider **X** footprint (face ±Z family). Regenerate with `node scripts/compare-tripo-meshy-facing.mjs`.

## Remaining compatibility

- `mesh_38abc6ff5624` (Project Content) was already corrupted by the old nest + extra wrapper yaw (height ~3.24 m, wider Z). Source assets were **not** overwritten. Re-import from a clean Tripo staging bake to replace it. Height-only re-normalize is now idempotent but cannot invent a correct facing undo without risking good assets.
- Manual browser check still needed for Characters / Animation / Level Play seating on a freshly imported Tripo character (pipeline covered by unit tests + AABB parity).

## Tests

- `glbPivot` — collapse, wrapper multiply, residual yaw, bake idempotency
- `tripoMeshyFacingParity` — Meshy/Tripo reference GLBs share wider-X + ground pivot; Tripo re-bake no-op
- Existing `tripoMcpModels` ensure height/sidecar coverage
