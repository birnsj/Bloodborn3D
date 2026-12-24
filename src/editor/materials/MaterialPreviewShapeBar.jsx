import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  IconBox,
  IconCone,
  IconCylinder,
  IconPlane,
  IconSphere,
  IconTorus,
} from '../../ui/icons.jsx';
import { PREVIEW_SHAPES } from './previewDisplayOptions.js';

const SHAPE_ICONS = {
  sphere: IconSphere,
  cube: IconBox,
  plane: IconPlane,
  cylinder: IconCylinder,
  cone: IconCone,
  torus: IconTorus,
};

/** Exclusive preview-shape icons on one bar. Labels stay on the accessible name only. */
export function MaterialPreviewShapeBar({ shape = 'sphere', onShapeChange }) {
  const current = PREVIEW_SHAPES.some((s) => s.id === shape) ? shape : 'sphere';
  return (
    <div className="bb-material-shape-bar" role="radiogroup" aria-label="Preview shape">
      {PREVIEW_SHAPES.map((s) => {
        const Icon = SHAPE_ICONS[s.id] || IconSphere;
        const selected = s.id === current;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={s.label}
            title={s.label}
            className={`bb-material-shape-bar__btn${selected ? ' is-active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onShapeChange?.(s.id);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            {...helpProps('materials.previewShape')}
          >
            <Icon className="bb-material-shape-bar__icon" width={16} height={16} />
          </button>
        );
      })}
    </div>
  );
}
