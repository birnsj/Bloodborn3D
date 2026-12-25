import { useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  canHandoffProjectArtFloatItem,
  resolveProjectArtFloatHandoffItem,
  runProjectArtFloatHandoff,
} from './projectArtFloatHandoff.js';

/**
 * Generation branch-out buttons on the Project Art floating preview.
 * Same actions as the library footer / right-click menu. No spend.
 */
export function ProjectArtFloatActions({
  item,
  region = null,
  disabled = false,
  registry,
  refreshRegistry,
  setWorkspace,
  notify,
  setStatus,
}) {
  const [busy, setBusy] = useState(false);
  const target = resolveProjectArtFloatHandoffItem(item);
  const canHandoff = canHandoffProjectArtFloatItem(target);
  const blocked = disabled || busy || !canHandoff;

  const run = async (action) => {
    if (blocked) return;
    setBusy(true);
    try {
      const res = await runProjectArtFloatHandoff(action, {
        item: target,
        region,
        registry,
        refreshRegistry,
        setWorkspace,
      });
      if (res?.message) {
        setStatus?.(res.message);
        notify?.(res.message, action === 'send-tripo' ? { dialog: false } : undefined);
      }
    } catch (err) {
      notify?.(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bb-project-art-preview__actions">
      <button
        type="button"
        className="bb-btn"
        disabled={blocked}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => { void run('use-as-reference'); }}
        {...helpProps('projectArt.action.useAsReference')}
      >
        Use as Reference
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--primary"
        disabled={blocked}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => { void run('send-generation'); }}
        {...helpProps('projectArt.action.sendToGeneration')}
      >
        Send to Generation
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={blocked}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => { void run('send-meshy'); }}
        {...helpProps('projectArt.action.sendToMeshy')}
      >
        {region ? 'Send Region to Meshy' : 'Send to Meshy'}
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={blocked}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => { void run('send-tripo'); }}
        {...helpProps('projectArt.action.sendToTripo')}
      >
        {region ? 'Send Region to Tripo' : 'Send to Tripo'}
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={blocked}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => { void run('send-whiteboard'); }}
        {...helpProps('projectArt.action.sendToWhiteboard')}
      >
        Send to Whiteboard
      </button>
    </div>
  );
}
