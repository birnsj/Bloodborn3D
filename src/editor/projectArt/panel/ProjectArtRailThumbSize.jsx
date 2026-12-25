import { helpProps } from '../../../ui/hoverHelp/helpProps.js';
import {
  PROJECT_ART_RAIL_THUMB_FALLBACK_MAX,
  PROJECT_ART_RAIL_THUMB_MIN,
  PROJECT_ART_RAIL_THUMB_STEP,
} from '../projectArtRailThumbPrefs.js';

/** Gallery title and Size slider, placed directly above left-rail Project Art thumbnails. */
export function ProjectArtRailGalleryHead({ value, onChange, max = PROJECT_ART_RAIL_THUMB_FALLBACK_MAX }) {
  return (
    <div className="bb-project-art-rail__gallery-head">
      <span {...helpProps('content.projectArtGallery')}>Gallery</span>
      <ProjectArtRailThumbSize value={value} onChange={onChange} max={max} />
    </div>
  );
}

/** Compact Size slider used by left-rail Project Art thumbnail grids. */
export function ProjectArtRailThumbSize({
  value,
  onChange,
  max = PROJECT_ART_RAIL_THUMB_FALLBACK_MAX,
}) {
  return (
    <label
      className="bb-project-art-rail__size"
      title="Thumbnail size"
      onPointerDown={(e) => e.stopPropagation()}
      {...helpProps('content.projectArtThumbSize')}
    >
      <span className="bb-muted">Size</span>
      <input
        type="range"
        min={PROJECT_ART_RAIL_THUMB_MIN}
        max={max}
        step={PROJECT_ART_RAIL_THUMB_STEP}
        value={value}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onWheel={(e) => e.preventDefault()}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label="Thumbnail size"
      />
      <span className="bb-project-art-rail__size-value">{value}</span>
    </label>
  );
}
