# Acceptance: Material Instances (Rendering stabilization, Phase 4)

A material can be an **instance** of a standalone parent. It is the same `material` asset kind with two
additive fields, so old assets load unchanged and `schemaVersion` is not bumped.

## Data

- `parentId`: id of a standalone material. `overrides`: sparse object whose keys are existing material
  field names (`roughness`, `baseColor`, `baseColorMapId`, ...).
- One level only: the parent must be standalone (no chains, no self-parent, no instance as parent).
- `shadingModel`, identity and preview fields are not overridable. Physical-only fields are overridable
  only on a physical parent.
- A missing or invalid parent never blocks loading: the instance resolves against defaults and a
  diagnostic (`MISSING_PARENT`, `SELF_PARENT`, `PARENT_IS_INSTANCE`, `OVERRIDE_IGNORED`) is shown.
- On disk an instance file holds identity, `shadingModel`, `parentId` and `overrides` only. A standalone
  file is written exactly as before.

## Behaviour

- Resolution is the pure `resolveMaterialInstance` in `src/materials/materialInstance.js`. The editor
  asset resolver (`getEffectiveMaterialDefinition`) and the player resolver both flatten an instance
  through its parent, so the runtime, `materialFactory` and thumbnails see an ordinary definition.
- The dev API validates the parent (HTTP 400, code `INVALID_MATERIAL_PARENT`), refuses to turn a material
  that has instances into an instance, records `parentId` in registry meta, and after a parent save
  re-bakes and refreshes the previews and meta of its instances.
- Ids are stable, so renaming a parent or an instance never breaks the link.
- Instances share textures but still create one THREE material per placement: this saves authoring, not
  draw calls. A material cache is a Phase 5 item.

## UI

- Material Editor: **New Instance**, **Convert to Instance...** (parent picker, field differences and any
  dropped settings shown before confirming), overrides list with **Reset** and **Reset all to parent**,
  shading model locked, **Generate PBR Maps** unavailable on an instance.
- Details panel material editor: same override handling.
- Content Browser (Asset Viewer): **Create Material Instance** on a standalone material, `material instance` label.
- Selected Surface Reflection on a shared material creates an instance (override only what changed).
- `node scripts/analyzeMaterialDuplicates.mjs`: read-only report of materials that share textures.
  Nothing is converted automatically.

## Checks

Automated: `src/tests/materialInstance.test.js` (resolution, diagnostics, override editing, draft
editing, sparse storage, dependents lookup, create/update validation, dependents refresh, player
resolver, duplicate analysis).

Checked in the browser (2026-12-13): New Instance from Hall Floor; edit roughness in the form, Save
(file holds only `overrides: { roughness }`, registry meta shows effective values); Convert to Instance
(diff shown, same id and name kept); player resolver on the real asset files.

Needs a manual check: Selected Surface Reflection edit on a shared material (instance fork), the Content
Browser **Create Material Instance** menu item, and a parent edit refreshing the thumbnails of its
instances.

## Not done

- Usage counts across levels, prefabs and static mesh overrides (`materialUsage` still counts structural
  slots only).
- Inherited fields are not dimmed in the form.
- No existing library material has been converted.
