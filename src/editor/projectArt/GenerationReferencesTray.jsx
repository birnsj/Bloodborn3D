import { useCallback } from 'react';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  clearGenerationReferences,
  removeGenerationReference,
} from '../aiAssets/aiAssetsUiStore.js';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import { addItemsAsGenerationReferences } from './generationHandoff.js';
import {
  buildTrayBackgroundMenuItems,
  buildTrayThumbMenuItems,
} from './projectArtMenus.js';
import {
  openFolder,
  projectArtCreateReferenceSet,
  projectArtPreviewUrl,
  selectOnly,
} from './projectArtStore.js';
import { useProjectArtItemsDrop } from './useProjectArtItemsDrop.js';

export function GenerationReferencesTray({
  refs, selectedItems, notify, setStatus, prompt, confirm, openFromEvent,
}) {
  const { sendArt } = useSendToWhiteboard();
  const pinItems = useCallback((items) => {
    const { added } = addItemsAsGenerationReferences(items);
    if (added) setStatus(`Added ${added} reference(s)`);
  }, [setStatus]);

  const { isOver, dropProps } = useProjectArtItemsDrop({
    onItems: pinItems,
    notify,
  });

  const saveReferenceSet = useCallback(async () => {
    if (!refs.length) return;
    const name = await prompt('Reference set name', {
      title: 'Save Reference Set',
      initialValue: 'Reference Set',
    });
    if (!name) return;
    try {
      await projectArtCreateReferenceSet({
        name,
        itemIds: refs.map((r) => r.id),
      });
      setStatus(`Saved reference set “${name}”`);
    } catch (err) {
      notify(err.message);
    }
  }, [refs, prompt, setStatus, notify]);

  const clearAll = useCallback(async () => {
    if (!refs.length) return;
    const ok = await confirm(`Clear ${refs.length} generation reference(s)?`, {
      title: 'Clear References',
      confirmLabel: 'Clear',
      tone: 'warning',
    });
    if (!ok) return;
    clearGenerationReferences();
    setStatus('Cleared generation references');
  }, [refs.length, confirm, setStatus]);

  const openRefInLibrary = useCallback(async (ref) => {
    if (!ref?.relativePath) return;
    const folder = ref.relativePath.includes('/')
      ? ref.relativePath.slice(0, ref.relativePath.lastIndexOf('/'))
      : '';
    try {
      await openFolder(folder);
      selectOnly(ref.id);
      setStatus(`Opened “${ref.title || ref.id}” in library`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  return (
    <div className="bb-project-art__tray" {...tutorialProps('projectArt.tray')}>
      <div
        className="bb-project-art__tray-head"
        onContextMenu={(event) => {
          if (event.target.closest('button')) return;
          openFromEvent(event, buildTrayBackgroundMenuItems({
            hasRefs: refs.length > 0,
            hasSelection: selectedItems.length > 0,
            run: (action) => {
              if (action === 'add-selection') {
                if (!selectedItems.length) return;
                pinItems(selectedItems);
              }
              if (action === 'clear') clearAll();
              if (action === 'save-set') saveReferenceSet();
            },
          }));
        }}
      >
        <span className="bb-field-caption">
          Generation References ({refs.length})
        </span>
        <div className="bb-project-art__tray-actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={!selectedItems.length}
            title="Add selected to tray"
            onClick={() => pinItems(selectedItems)}
          >
            +
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={!refs.length}
            onClick={saveReferenceSet}
          >
            Save Reference Set
          </button>
        </div>
      </div>
      <div
        className={`bb-project-art__tray-strip${isOver ? ' is-drop-target' : ''}`}
        title="Drop Project Art or Drive images here to pin as generation references"
        {...dropProps}
        onContextMenu={(event) => {
          if (event.target !== event.currentTarget
            && !event.target?.classList?.contains('bb-project-art__tray-empty')) {
            return;
          }
          openFromEvent(event, buildTrayBackgroundMenuItems({
            hasRefs: refs.length > 0,
            run: (action) => {
              if (action === 'clear') clearAll();
              if (action === 'save-set') saveReferenceSet();
            },
          }));
        }}
      >
        {refs.map((ref) => {
          const url = projectArtPreviewUrl(ref.relativePath);
          return (
            <div
              key={ref.id}
              className="bb-project-art__tray-thumb"
              title={ref.title}
              onContextMenu={(event) => {
                openFromEvent(event, buildTrayThumbMenuItems({
                  ref,
                  run: (action) => {
                    if (action === 'remove') {
                      removeGenerationReference(ref.id);
                      setStatus(`Removed “${ref.title || ref.id}” from tray`);
                    }
                    if (action === 'open') openRefInLibrary(ref);
                    if (action === 'send-whiteboard') sendArt(ref);
                  },
                }));
              }}
            >
              {url ? (
                <img
                  src={url}
                  alt=""
                  draggable={false}
                  onContextMenu={(event) => {
                    openFromEvent(event, buildTrayThumbMenuItems({
                      ref,
                      run: (action) => {
                        if (action === 'remove') {
                          removeGenerationReference(ref.id);
                          setStatus(`Removed “${ref.title || ref.id}” from tray`);
                        }
                        if (action === 'open') openRefInLibrary(ref);
                        if (action === 'send-whiteboard') sendArt(ref);
                      },
                    }));
                  }}
                />
              ) : <span className="bb-muted">?</span>}
              <button
                type="button"
                className="bb-project-art__tray-remove"
                aria-label={`Remove ${ref.title}`}
                onClick={() => removeGenerationReference(ref.id)}
              >
                ×
              </button>
            </div>
          );
        })}
        {!refs.length && (
          <span className="bb-muted bb-project-art__tray-empty">
            Drop Project Art images here, or select and click + (persists across tabs)
          </span>
        )}
      </div>
    </div>
  );
}
