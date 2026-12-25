import { useState } from 'react';
import { MAX_GRID_LINE_EU } from '../../materials/modularGridSpec.js';

const SWATCHES = [
  ['background', 'Background'],
  ['line', 'Lines'],
  ['label', 'Labels'],
];

export function GridColorsPanel({ initial, targetCount, onApply, onClose, onPickColor }) {
  const [colors, setColors] = useState(initial.colors);
  const [lineWidthEu, setLineWidthEu] = useState(initial.lineWidthEu);
  const [majorLineWidthEu, setMajorLineWidthEu] = useState(initial.majorLineWidthEu);
  const [labels, setLabels] = useState(initial.labels);

  const widthField = (label, value, set) => (
    <label className="bb-modpiece__field">
      <span>{label}</span>
      <input
        className="bb-input"
        type="number"
        min={0.25}
        max={MAX_GRID_LINE_EU}
        step={0.25}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
      />
    </label>
  );

  return (
    <div className="bb-modpiece__colors" role="group" aria-label="Grid colors">
      {SWATCHES.map(([key, label]) => (
        <label key={key} className="bb-modpiece__field">
          <span>{label}</span>
          <button
            type="button"
            className="bb-modpiece__swatch"
            style={{ background: colors[key] }}
            aria-label={`${label} color ${colors[key]}`}
            onClick={async () => {
              const picked = await onPickColor(colors[key]);
              if (picked) setColors((current) => ({ ...current, [key]: picked }));
            }}
          />
        </label>
      ))}
      {widthField('Cell line (eu)', lineWidthEu, setLineWidthEu)}
      {widthField('Edge line (eu)', majorLineWidthEu, setMajorLineWidthEu)}
      <label className="bb-modpiece__check">
        <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
        Labels on Custom Grid
      </label>
      <button
        type="button"
        className="bb-btn"
        onClick={() => onApply({ colors, lineWidthEu, majorLineWidthEu, labels })}
      >
        {targetCount ? `Apply to ${targetCount} selected` : 'Apply to all rows'}
      </button>
      <button type="button" className="bb-btn" onClick={onClose}>Close</button>
    </div>
  );
}
