import { useState, useSyncExternalStore } from 'react';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import {
  removeCanvasMeshPreview,
} from './canvasMeshPreviewStore.js';
import { saveCanvasMeshPreview } from './canvasPromptMesh.js';
import { setCanvasMessage } from './canvasStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/**
 * Session-only orbit preview of a Tripo/Meshy result on the Whiteboard (before Save).
 */
export function CanvasMeshPreviewCard({ preview }) {
  const { refreshRegistry } = useAssetBrowser();
  const [busy, setBusy] = useState(false);
  const measuringRig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);

  const onSave = async () => {
    setBusy(true);
    setCanvasMessage(null);
    try {
      const res = await saveCanvasMeshPreview(preview, { refreshRegistry });
      if (res?.cancelled) {
        setCanvasMessage('Save cancelled.');
        return;
      }
      setCanvasMessage(`Saved “${res.name}” to Project Content.`);
    } catch (err) {
      setCanvasMessage(err?.message || 'Could not save mesh.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="bb-canvas-mesh-preview"
      style={{
        left: preview.x,
        top: preview.y,
        width: preview.w,
        height: preview.h,
      }}
    >
      <div className="bb-canvas-mesh-preview__bar">
        <span className="bb-canvas-mesh-preview__title" title={preview.title}>
          {preview.title}
        </span>
        <span className="bb-canvas-mesh-preview__actions">
          <button
            type="button"
            className="bb-canvas-btn"
            disabled={busy}
            title="Save into Project Content (folder picker)"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => void onSave()}
          >
            Save
          </button>
          <button
            type="button"
            className="bb-canvas-prompt-node__delete"
            disabled={busy}
            title="Discard preview"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => removeCanvasMeshPreview(preview.id)}
          >
            ×
          </button>
        </span>
      </div>
      <div className="bb-canvas-mesh-preview__stage">
        <MeshyModelPreview
          url={preview.modelUrl}
          showChrome={false}
          lightIntensity={1}
          enableScaleMarks
          scaleMarksChrome={false}
          showScaleMarks={measuringRig.show}
        />
      </div>
      <span className="bb-canvas-mesh-preview__badge">
        Preview · {preview.providerId === 'meshy' ? 'Meshy' : 'Tripo'}
      </span>
    </div>
  );
}
