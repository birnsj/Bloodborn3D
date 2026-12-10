# Diagnostic — Meshy Character Generation & Auto-Rig Integration

**Date:** 2026-11-28  
**CLI:** meshy-cli **0.8.8** (`C:\Users\birns\AppData\Roaming\npm\meshy`)  
**Docs checked:** [Image to 3D](https://docs.meshy.ai/en/api/image-to-3d), [Models](https://docs.meshy.ai/en/api/models), [Remesh](https://docs.meshy.ai/en/api/remesh), [Rigging](https://docs.meshy.ai/en/api/rigging), [Remesh vs Smart Topology blog](https://www.meshy.ai/developers/blog/remesh-vs-smart-topology-game-character/)

## Verdict (verified)

The irregular triangular topology on existing character imports is **Meshy Smart Topology (T2.5) output at ~5 000 faces**, not a BloodBound silent-override of remesh/quad settings, not wrong-file selection on those jobs, and not import simplification.

BloodBound **did** send `model_type=smart-topology`, `ai_model=meshy-t2.5`, `target_polycount=5000`, `should_remesh=false` — and the imported GLBs measure **~5 077 triangles** (mode 4). That matches Meshy’s documented T2.5 behavior (triangles only; face count ≈ target).

---

## 1. Meshy capabilities (CLI + official API)

| Topic | Verified |
| --- | --- |
| Character geometry models | Smart Topology: `meshy-t2.5` (default), `meshy-t2`. Standard: `meshy-7.1`, `meshy-6`, `meshy-6-lite` |
| Smart vs Standard | Smart Topology ignores remesh / pre-remesh / decimation; native `target_polycount`. Quad → **400** |
| Triangle / quad | Smart Topology: **triangles only**. Quads: Standard + Remesh `topology: quad` (or Remesh API) |
| Target polycount | T2.5: 100–30 000 (default **15 000**). T2: 100–15 000. Remesh: 100–300 000 |
| Pose | CLI `--pose-mode` `a-pose` \| `t-pose` \| `auto` (omit ≈ default) |
| Auto-rig | `meshy rigging create`; textured humanoid/quadruped; ≤380 k tris; face +Z; height_meters |
| Formats | glb/obj/fbx/stl/usdz/3mf; GLB is triangulated for GPU |
| CLI parity | `image-to-3d create` exposes model-type, ai-model, polycount, texture, pose, enhancement; remesh fields via `--data` (flags win) |
| Meshy “game character to rig” pair | **T2.5 + N1** @ example 15 000 faces. N1 = base color only (no PBR) |

---

## 2. Settings propagation audit

| Setting | UI | Store | Validate | CLI argv / `--data` | Reached Meshy (existing jobs) |
| --- | --- | --- | --- | --- | --- |
| `model_type` | yes | yes | yes | `--model-type` | yes (`smart-topology`) |
| `ai_model` (T2.5) | yes | yes | yes | `--ai-model` | yes |
| `target_polycount` | yes | yes | yes | `--target-polycount` (smart only) | yes (`5000`) |
| `should_remesh` | gated | yes | forced false on smart | `--data` only for Standard | n/a (false) |
| `topology` | gated | forced triangle on smart | rejects non-triangle on smart | `--data` with remesh | triangle |
| `pose_mode` | Character | yes | Character-only | `--pose-mode` when set | **omitted** on prior gens (old preset `''`) |
| `texture_model` / PBR | yes | yes | yes | flags | `meshy-7` + PBR |
| Category flip | was resetting remesh via full preset | **fixed** | — | — | — |
| Connect/refresh | was reseeding catalog defaults every time | **fixed** | — | — | — |

**CLI `--data` precedence:** flags win over `--data` (CLI help). BloodBound puts Standard remesh/topology/polycount in `--data` and Smart Topology polycount on flags — correct.

---

## 3. Suspect areas — verification

| Suspect | Result |
| --- | --- |
| Game Character preset = T2.5 / Smart / 5 k / triangle / remesh off | **Confirmed** (old preset). Explains topology; not a wiring bug |
| Category switch reapplies preset / resets remesh | **Confirmed defect** — fixed (category-only fields now) |
| Connect refresh restores catalog defaults | **Confirmed defect** — fixed (seed only if form still baseline) |
| Smart Topology forces triangle | **Correct API behavior** (not a bug) |
| `findDownloadedGlb` first file | **Latent risk** when remesh + pre-remesh both downloaded; **not** the cause of current Smart Topology imports (single `model.glb`). Fixed with deterministic preference |
| GLB triangulation obscures quads | True for GLB viewing; Smart Topology never had quads |
| Import simplifies mesh | **False** — `normalizeMeshyImportGlb` only rebakes root transform/scale; binary geometry unchanged |

---

## 4. Existing generation evidence

Assets in `public/assets/registry.json` (tags `meshy` + `character`):

| Asset | Task ID | Requested | Measured tris | Notes |
| --- | --- | --- | --- | --- |
| `mesh_c34066cb0284` / `mesh_169ce4c7d120` | `01a2166f-8302-7268-9294-791fd048bd23` | T2.5 smart, 5000, remesh false, meshy-7 PBR | 5077 | PRINCIPAL BUGGELSBY |
| `mesh_34f557c0b8ee` | `01a216a8-a7b4-75e0-8a7c-18679f531117` | same | 5094 | Beauty Pageant Queen |
| `mesh_b18711df23cd` | `01a216b1-c16c-7745-a99c-1bb635d339b1` | same | 5092 | Plague Doctor |

Stored `meshyCliArgv` matches the request. CLI `image-to-3d get` on the first task: **SUCCEEDED**, `model_urls.glb` only, **15 credits** consumed. No second remeshed artifact on that task.

`.meshy-staging/` is empty in the workspace now (gitignored); provenance lives on registry meta.

---

## 5. Corrections shipped

1. **Character preset** → T2.5, **15 000** faces, **A-pose**, remesh off, **meshy-7 + PBR** (BloodBound needs PBR; Meshy’s N1 recommendation is documented as the stylized/no-PBR alternative).
2. **Category switch** no longer spreads the full preset over remesh/polycount/topology.
3. **Connect/refresh** no longer overwrites an edited form with catalog defaults.
4. **GLB picker** prefers `model.glb` and avoids pre-remesh when remesh was requested.
5. Regression tests: `meshyImageTo3d`, `meshyUiFormPersistence`, `meshyDownloadSelect`.

---

## 6. Recommended character generation settings

**Primary (BloodBound Characters + PBR + Meshy auto-rig) — Preset `High quality`:**

- Category: Character  
- Mesh: Smart Topology · **Meshy T2.5**  
- Target faces: **15 000**  
- Remesh: off (N/A)  
- Pose: **T-pose**  
- Include objects: **off** (clean full-body reference; no props in frame)  
- Textures: on · **meshy-7** · **4K** · **PBR on** · readable texture prompt  
- Formats: GLB  

Editor **Preset** select (Age-style quality tiers) for Character and Game Prop:

| Preset | Character | Game Prop |
| --- | --- | --- |
| **High quality** | 15 000 · 4K (default) | 10 000 · 4K |
| **Medium quality** | 10 000 · 2K | 5 000 · 2K (default) |
| **Low quality** | 5 000 · 2K | 2 500 · 2K |
| **High quality (Quad)** | 20 000 remesh | 15 000 remesh |
| **Stylized** | 15 000 · N1 | 5 000 · N1 |

meshy-7 tiers use a readable texture prompt; N1 cannot. See `CHARACTER_GENERATION_PRESETS` / `PROP_GENERATION_PRESETS` in `meshyModels.js`.

**Why not quads for default High?** Quads need Standard + remesh (extra cost/time). Meshy’s “game character to rig” path is Smart Topology T2.5. Expect **irregular triangles**; evaluate deformation, not edge-loop aesthetics alone.

**Alt (Meshy stylized pair):** Preset **Stylized** — T2.5 + **meshy-n1**, PBR off, A-pose.

**Alt (quad edge-flow):** Preset **High quality (Quad)** — `meshy-7.1` remesh quad @ 20 k; approve spend separately.

---

## 7. End-to-end acceptance (credits)

**No new paid generation was run in this diagnostic.** Existing assets already prove the old 5 k Smart Topology path.

To validate the **updated** preset (15 k + A-pose) and auto-rig:

| Item | Value |
| --- | --- |
| Purpose | Confirm 15 k T2.5 + A-pose meshes deform acceptably under Meshy rigging |
| Settings | GAME_CHARACTER_PRESET above |
| Expected credits | Mesh 5 + texture 10 (2K meshy-7) ≈ **15** (same band as prior jobs); Ultra not used |
| Then | Auto-rig from succeeded task (`height_meters` ≈ 1.7–1.8) — separate rigging credits per Meshy pricing |
| Pass criteria | Settings in provenance/argv; ~15 k tris; textures/PBR present; rigged GLB imports with skins/weights; bind pose upright; spot-check shoulder/elbow/hip/knee in external viewer if Characters playback is bind-pose only |

**Approval required before spending.** Do not treat unit tests or API SUCCEEDED alone as game-ready.

---

## 8. Remaining Meshy limitations (not BloodBound bugs)

- Smart Topology cannot emit quads or classic deformation edge loops.
- GLB display is triangle meshes even when source remesh was quad-dominant.
- Meshy auto-rig needs clear humanoid/quadruped structure, textures, +Z face, ≤380 k tris.
- Characters workspace v0 is library/bind-pose oriented; full animation playback is out of scope here.

---

## Assumptions vs verified

| Claim | Status |
| --- | --- |
| Prior 5 k character jobs used Smart Topology T2.5 as stored | **Verified** (registry argv + GLB counts) |
| Import did not alter topology | **Verified** (glbPivot docs + code) |
| Category/connect form resets | **Verified** in code; fixed |
| 15 k + A-pose will look “game-ready” for every reference | **Assumption** — needs one approved paid run + rig/deform check |
| N1 textures are better for stylized characters | **Meshy docs claim** — not A/B tested in this pass |
