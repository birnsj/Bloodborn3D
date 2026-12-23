import { Collapsible } from '../../ui/Collapsible.jsx';
import { yawOnlySpawnRotation } from '../../core/spawnFacing.js';
import { AxisInputs } from './scrubFields.jsx';

export function TransformDetailsSection({
  selectedActor,
  gridSize,
  disabled,
  updateSelectedTransform,
}) {
  const spawn = Boolean(selectedActor.getComponent?.('PlayerSpawn'));
  const rotationValues = spawn
    ? yawOnlySpawnRotation(selectedActor.transform.rotation)
    : selectedActor.transform.rotation;
  return (
    <Collapsible title="Transform" storageKey="details.transform">
      <div className="bb-field-caption">Location</div>
      <AxisInputs
        values={selectedActor.transform.position}
        step={gridSize}
        disabled={disabled}
        helpId="details.transform.location"
        onChange={(partial) => updateSelectedTransform({ position: partial })}
      />
      <div className="bb-field-caption">Rotation</div>
      <AxisInputs
        values={rotationValues}
        step={1}
        disabled={disabled}
        helpId="details.transform.rotation"
        onChange={(partial) => updateSelectedTransform({ rotation: partial }, { snap: false })}
      />
      <div className="bb-field-caption">Scale</div>
      <AxisInputs
        values={selectedActor.transform.scale}
        step={0.1}
        disabled={disabled}
        helpId="details.transform.scale"
        onChange={(partial) => updateSelectedTransform({ scale: partial }, { snap: false })}
      />
    </Collapsible>
  );
}
