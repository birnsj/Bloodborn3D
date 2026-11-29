import { Collapsible } from '../../ui/Collapsible.jsx';
import { AxisInputs } from './scrubFields.jsx';

export function TransformDetailsSection({
  selectedActor,
  gridSize,
  disabled,
  updateSelectedTransform,
}) {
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
        values={selectedActor.transform.rotation}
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
