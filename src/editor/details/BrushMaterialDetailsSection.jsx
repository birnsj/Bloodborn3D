import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { FACE_KEYS } from '../../materials/MaterialDefinition.js';
import { MaterialDefinitionEditor } from './MaterialDefinitionEditor.jsx';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function BrushMaterialDetailsSection({
  brush,
  convexBrush,
  disabled,
  materials,
  selectedAsset,
  selectAsset,
  updateSelectedBrush,
  updateSelectedConvexBrush,
  getMaterialDefinition,
  saveMaterialDefinition,
}) {
  const matComp = brush || convexBrush;
  const updateMat = brush ? updateSelectedBrush : updateSelectedConvexBrush;
  return (
    <Collapsible title="Material" storageKey="details.material">
      <label className="bb-field" {...helpProps('details.material.id')}>
        <span className="bb-field__label">Material</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={matComp.materialId || ''}
          onChange={(e) => {
            const id = e.target.value || null;
            updateMat(actorMaterialAssignPatch(id));
            if (id) selectAsset(id);
          }}
        >
          <option value="">(fallback color)</option>
          {materials.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </label>
      {selectedAsset?.type === 'material' && selectedAsset.id !== matComp.materialId && (
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => updateMat(actorMaterialAssignPatch(selectedAsset.id))}
        >
          Assign selected: {selectedAsset.name}
        </button>
      )}
      <div className="bb-field-caption">UV Scale</div>
      <div className="bb-axis-row" {...helpProps('details.material.uv')}>
        <span className="bb-axis">U</span>
        <ScrubNumberInput
          className="bb-input"
          step={0.1}
          disabled={disabled}
          value={matComp.uv?.scale?.x ?? 1}
          onChange={(v) => updateMat({
            uv: {
              ...matComp.uv,
              scale: { ...matComp.uv.scale, x: v },
            },
          })}
        />
        <span className="bb-axis">V</span>
        <ScrubNumberInput
          className="bb-input"
          step={0.1}
          disabled={disabled}
          value={matComp.uv?.scale?.y ?? 1}
          onChange={(v) => updateMat({
            uv: {
              ...matComp.uv,
              scale: { ...matComp.uv.scale, y: v },
            },
          })}
        />
      </div>
      <div className="bb-field-caption">UV Offset</div>
      <div className="bb-axis-row" {...helpProps('details.material.uv')}>
        <span className="bb-axis">U</span>
        <ScrubNumberInput
          className="bb-input"
          step={0.05}
          disabled={disabled}
          value={matComp.uv?.offset?.x ?? 0}
          onChange={(v) => updateMat({
            uv: {
              ...matComp.uv,
              offset: { ...matComp.uv.offset, x: v },
            },
          })}
        />
        <span className="bb-axis">V</span>
        <ScrubNumberInput
          className="bb-input"
          step={0.05}
          disabled={disabled}
          value={matComp.uv?.offset?.y ?? 0}
          onChange={(v) => updateMat({
            uv: {
              ...matComp.uv,
              offset: { ...matComp.uv.offset, y: v },
            },
          })}
        />
      </div>
      <label className="bb-field" {...helpProps('details.material.uv')}>
        <span className="bb-field__label">UV Rotation°</span>
        <ScrubNumberInput
          className="bb-input"
          step={1}
          disabled={disabled}
          value={matComp.uv?.rotation ?? 0}
          onChange={(v) => updateMat({
            uv: { ...matComp.uv, rotation: v },
          })}
        />
      </label>

      <div className="bb-field-caption">Per-face overrides</div>
      {(brush ? FACE_KEYS : (convexBrush?.geometry?.faces || []).map((f) => f.id)).map((face) => (
        <label key={face} className="bb-field">
          <span className="bb-field__label">{face}</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={matComp.faceMaterials?.[face] || ''}
            onChange={(e) => {
              const next = { ...(matComp.faceMaterials || {}) };
              if (!e.target.value) delete next[face];
              else next[face] = e.target.value;
              updateMat({
                faceMaterials: Object.keys(next).length ? next : null,
              });
            }}
          >
            <option value="">(actor material)</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </label>
      ))}

      {matComp.materialId && (
        <MaterialDefinitionEditor
          materialId={matComp.materialId}
          disabled={disabled}
          getMaterialDefinition={getMaterialDefinition}
          saveMaterialDefinition={saveMaterialDefinition}
          onSavedAs={(id) => updateMat({ materialId: id })}
        />
      )}
    </Collapsible>
  );
}
