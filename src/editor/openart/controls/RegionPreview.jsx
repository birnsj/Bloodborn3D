import { useEffect, useState } from 'react';
import { suppressNativeImageMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';

/**
 * Visual for the Project Art selected region in Asset Generation.
 * Prefers the staged crop file; on failure / missing crop, CSS-crops the source.
 */
export function RegionPreview({
  cropSrc, sourceSrc, region, staged = false, onContextMenu,
}) {
  const [cropFailed, setCropFailed] = useState(false);
  const w = Math.max(0.001, Number(region?.width) || 0);
  const h = Math.max(0.001, Number(region?.height) || 0);
  const x = Number(region?.x) || 0;
  const y = Number(region?.y) || 0;
  const title = region?.title || 'Selected region';
  const useCrop = Boolean(cropSrc) && !cropFailed;
  const handleMenu = onContextMenu || suppressNativeImageMenu;

  useEffect(() => {
    setCropFailed(false);
  }, [cropSrc]);

  if (useCrop) {
    return (
      <div
        className={`bb-openart__region-thumb${staged ? ' is-staged' : ''}`}
        title={staged ? `${title} (cropped reference)` : title}
        onContextMenu={handleMenu}
      >
        <img
          src={cropSrc}
          alt={title}
          draggable={false}
          onError={() => setCropFailed(true)}
          onContextMenu={handleMenu}
        />
      </div>
    );
  }

  if (!sourceSrc) {
    return (
      <div className="bb-openart__region-thumb is-empty" title="No region preview">
        <span className="bb-muted">No preview</span>
      </div>
    );
  }

  return (
    <div
      className={`bb-openart__region-thumb${staged ? ' is-staged' : ''}`}
      title={title}
      style={{ aspectRatio: `${w} / ${h}` }}
      onContextMenu={handleMenu}
    >
      <img
        className="bb-openart__region-thumb-crop"
        src={sourceSrc}
        alt={title}
        draggable={false}
        onContextMenu={handleMenu}
        style={{
          width: `${100 / w}%`,
          height: `${100 / h}%`,
          left: `${(-x / w) * 100}%`,
          top: `${(-y / h) * 100}%`,
        }}
      />
    </div>
  );
}
