import { DEFAULT_WORLD_SCENE } from '../../core/World.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WorldSliderNumber } from './scrubFields.jsx';

const NOISE_FIELDS = [
  {
    key: 'noiseStrength',
    label: 'Noise strength',
    help: 'world.scene.noiseStrength',
    edit: 'Edit fog noiseStrength',
    step: 0.01,
    min: 0,
    max: 1,
  },
  {
    key: 'noiseScale',
    label: 'Noise scale',
    help: 'world.scene.noiseScale',
    edit: 'Edit fog noiseScale',
    step: 0.01,
    min: 0.05,
    max: 4,
  },
  {
    key: 'noiseSpeed',
    label: 'Noise speed',
    help: 'world.scene.noiseSpeed',
    edit: 'Edit fog noiseSpeed',
    step: 0.01,
    min: 0,
    max: 2,
  },
  {
    key: 'noiseOpacity',
    label: 'Noise opacity',
    help: 'world.scene.noiseOpacity',
    edit: 'Edit fog noiseOpacity',
    step: 0.01,
    min: 0,
    max: 1,
  },
  {
    key: 'noiseContrast',
    label: 'Noise contrast',
    help: 'world.scene.noiseContrast',
    edit: 'Edit fog noiseContrast',
    step: 0.01,
    min: 0.5,
    max: 4,
  },
  {
    key: 'noiseCoverage',
    label: 'Noise coverage',
    help: 'world.scene.noiseCoverage',
    edit: 'Edit fog noiseCoverage',
    step: 0.01,
    min: 0,
    max: 1,
  },
  {
    key: 'noiseSheetSize',
    label: 'Sheet size (m)',
    help: 'world.scene.noiseSheetSize',
    edit: 'Edit fog noiseSheetSize',
    step: 0.5,
    min: 4,
    max: 40,
  },
  {
    key: 'noiseFollowLag',
    label: 'Follow lag (s)',
    help: 'world.scene.noiseFollowLag',
    edit: 'Edit fog noiseFollowLag',
    step: 0.01,
    min: 0.05,
    max: 2,
  },
];

export function WorldFogNoiseFields({ fog, disabled }) {
  return NOISE_FIELDS.map((field) => (
    <div className="bb-field bb-field--slider" key={field.key} {...helpProps(field.help)}>
      <span className="bb-field__label">{field.label}</span>
      <WorldSliderNumber
        patch={(v) => ({ fog: { [field.key]: v } })}
        label={field.label}
        fieldKey={`scene.fog.${field.key}`}
        step={field.step}
        min={field.min}
        max={field.max}
        disabled={disabled}
        value={fog[field.key] ?? DEFAULT_WORLD_SCENE.fog[field.key]}
      />
    </div>
  ));
}
