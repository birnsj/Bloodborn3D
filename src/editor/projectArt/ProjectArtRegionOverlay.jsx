import { useRef } from 'react';
import { REGION_CORNER_IDS, regionCorners } from './regionCorners.js';

function layoutPoint(corner, imageLayout) {
  return {
    x: imageLayout.offX + corner.x * imageLayout.w,
    y: imageLayout.offY + corner.y * imageLayout.h,
  };
}

function rectStyle(region, imageLayout) {
  return {
    left: imageLayout.offX + region.x * imageLayout.w,
    top: imageLayout.offY + region.y * imageLayout.h,
    width: region.width * imageLayout.w,
    height: region.height * imageLayout.h,
  };
}

/**
 * Region overlay for Project Art previews.
 * Drawing still shows an axis-aligned box. A committed region draws its four
 * corners; Edit Region makes those corners draggable.
 */
export function ProjectArtRegionOverlay({
  region,
  imageLayout,
  drawing = false,
  editMode = false,
  onCornerPointerDown,
  onCornerPointerMove,
  onCornerPointerUp,
}) {
  const dragIndexRef = useRef(-1);
  if (!region || !imageLayout) return null;

  if (drawing) {
    return (
      <div
        className="bb-project-art-detail__region"
        style={rectStyle(region, imageLayout)}
        aria-label="Selected region"
      >
        <span className="bb-project-art-detail__region-handle is-nw" />
        <span className="bb-project-art-detail__region-handle is-ne" />
        <span className="bb-project-art-detail__region-handle is-sw" />
        <span className="bb-project-art-detail__region-handle is-se" />
      </div>
    );
  }

  const corners = regionCorners(region).map((corner) => layoutPoint(corner, imageLayout));
  const points = corners.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      className={`bb-project-art-region-quad${editMode ? ' is-editing' : ''}`}
      aria-label="Selected region"
    >
      <svg className="bb-project-art-region-quad__svg" aria-hidden="true">
        <polygon
          className="bb-project-art-region-quad__fill"
          points={points}
        />
      </svg>
      {corners.map((p, index) => {
        const id = REGION_CORNER_IDS[index];
        if (!editMode) {
          return (
            <span
              key={id}
              className={`bb-project-art-detail__region-handle is-free is-${id}`}
              style={{ left: p.x, top: p.y }}
            />
          );
        }
        return (
          <button
            key={id}
            type="button"
            className={`bb-project-art-detail__region-handle is-free is-edit is-${id}`}
            style={{ left: p.x, top: p.y }}
            aria-label={`Move ${id.toUpperCase()} corner`}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.stopPropagation();
              dragIndexRef.current = index;
              event.currentTarget.setPointerCapture?.(event.pointerId);
              onCornerPointerDown?.(index, event);
            }}
            onPointerMove={(event) => {
              if (dragIndexRef.current !== index) return;
              onCornerPointerMove?.(index, event);
            }}
            onPointerUp={(event) => {
              if (dragIndexRef.current !== index) return;
              dragIndexRef.current = -1;
              try {
                event.currentTarget.releasePointerCapture?.(event.pointerId);
              } catch {
                /* ignore */
              }
              onCornerPointerUp?.(index, event);
            }}
            onPointerCancel={(event) => {
              if (dragIndexRef.current !== index) return;
              dragIndexRef.current = -1;
              onCornerPointerUp?.(index, event);
            }}
          />
        );
      })}
    </div>
  );
}
