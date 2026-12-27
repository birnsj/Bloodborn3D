import { useCallback, useEffect, useRef, useState } from 'react';
import { AssetThumbnail } from './AssetThumbnail.jsx';
import { TextureInspector } from './TextureInspector.jsx';
import { TexturePreviewCanvas } from './TexturePreviewCanvas.jsx';
import {
  describeSampler,
  estimateTextureGpuBytes,
  formatBytes,
  isCompressedTextureMeta,
  isCompressedTexturePath,
  normalizeTextureSampler,
} from '../../assets/textureSampling.js';
import {
  Collapsible,
  CollapsibleGroup,
  CollapsibleGroupToolbar,
} from '../../ui/Collapsible.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditor } from '../EditorContext.jsx';
import { TEXTURE_TILE_EDITOR_UNITS } from '../../geometry/uvMapping.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import { SAVE_AS_LABEL } from '../saveAs.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { IconCancel, IconRedo, IconSave, IconSaveAs, IconUndo } from '../../ui/icons.jsx';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';

/**
 * Texture Editor — full texture preview on the left, single scrolling
 * details column on the right (flat Identity / Sampling / Transform).
 * Floating / dockable Level Editor panel.
 */
export function TextureEditor({
  asset,
  multiCount = 1,
  updateTextureMeta,
  notify,
  onClose = null,
  /** (meta: {sampler, transform, width?, height?}) => Promise — copies the texture with the draft meta. */
  onSaveAs = null,
}) {
  const { gridSize } = useEditor();
  const rootRef = useRef(null);
  const [draft, setDraft] = useState(null);
  const [savingAs, setSavingAs] = useState(false);

  const runSaveAs = useCallback(async () => {
    if (!onSaveAs) return;
    const meta = {};
    if (draft?.sampler) meta.sampler = draft.sampler;
    if (draft?.transform) meta.transform = draft.transform;
    if (Number(draft?.width) > 0) meta.width = Number(draft.width);
    if (Number(draft?.height) > 0) meta.height = Number(draft.height);
    setSavingAs(true);
    try {
      await onSaveAs(meta);
    } catch (err) {
      notify?.(err.message || 'Save As failed');
    } finally {
      setSavingAs(false);
    }
  }, [draft, notify, onSaveAs]);
  const viewApiRef = useRef(null);
  const dirtyRef = useRef(false);
  const saveRef = useRef(null);

  const onDraftChange = useCallback((next) => {
    setDraft(next);
    dirtyRef.current = Boolean(next?.dirty);
    saveRef.current = next?.save || null;
  }, []);

  useEffect(() => registerSaveAllModule({
    id: 'texture-draft',
    label: 'Texture',
    isDirty: () => dirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);

  useDraftSaveHotkey({
    rootRef,
    dirty: Boolean(draft?.dirty),
    saving: Boolean(draft?.busy),
    save: () => draft?.save?.(),
  });
  useAssetCloseGuard('textureEditor', {
    label: 'Texture',
    dirty: Boolean(draft?.dirty),
    save: async () => {
      if (typeof draft?.save !== 'function') throw new Error('Could not save the texture');
      await draft.save();
    },
    discard: () => draft?.revert?.(),
  });

  useDraftUndoHotkey({
    rootRef,
    undo: () => draft?.undo?.(),
    redo: () => draft?.redo?.(),
  });

  useEffect(() => {
    if (!onClose) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Only Escape pressed in this editor; dialogs and the rest of the app keep their own.
      if (!rootRef.current?.contains(e.target) || document.querySelector('.bb-dialog-root')) return;
      // In a field, Escape cancels that edit.
      if (e.target.closest?.('input, textarea, select')) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  if (!asset || asset.type !== 'texture') return null;

  const meta = asset.meta || {};
  const compressed = isCompressedTexturePath(asset.path || asset.url)
    || isCompressedTextureMeta(meta);
  const sampler = normalizeTextureSampler(draft?.sampler ?? meta.sampler, { compressed });
  const samplerBits = describeSampler(sampler);
  const width = Number(draft?.width) || Number(meta.width) || 0;
  const height = Number(draft?.height) || Number(meta.height) || 0;
  const dimLabel = width && height ? `${width}×${height}` : '—';
  const format = meta.format || (asset.path || '').split('.').pop() || '—';
  const alpha = meta.hasAlpha == null ? 'α?' : (meta.hasAlpha ? 'α' : 'opaque');
  const gpuEstimate = estimateTextureGpuBytes({
    width,
    height,
    generateMipmaps: sampler.generateMipmaps,
    compressed,
    bytes: Number(meta.bytes) || 0,
  });
  const dirty = Boolean(draft?.dirty);
  const busy = Boolean(draft?.busy);

  return (
    <div
      className="bb-texture-editor"
      ref={rootRef}
      // Escape and undo act on whatever has focus (useDraftUndoHotkey keeps it here on a click).
      tabIndex={-1}
      data-texture-editor={asset.id}
      {...tutorialProps('details.textureEditor')}
    >
      <div className="bb-texture-editor__viewport" aria-label="Texture preview">
        <TexturePreviewCanvas
          url={asset.url || asset.preview?.url}
          path={asset.path}
          sampler={draft?.sampler ?? asset.meta?.sampler}
          transform={draft?.transform ?? asset.meta?.transform}
          channelView={draft?.channelView || 'rgba'}
          compressed={compressed}
          navigable
          showUnitGrid
          gridSizeEditorUnits={gridSize}
          viewApiRef={viewApiRef}
        />
        <div className="bb-texture-editor__grid-legend" aria-hidden="true">
          Grid {gridSize} eu · 1 UV = {TEXTURE_TILE_EDITOR_UNITS} eu (1 m)
        </div>
      </div>

      <aside className="bb-texture-editor__sidebar" aria-label="Texture details">
        <EditorIdentityBar editorId="textureEditor" />
        <CollapsibleGroup showControls={false} storagePrefixes={['textureEditor.']}>
          <div className="bb-texture-editor__sidebar-toolbar">
            <EditorActionBar
              label="Texture actions"
              groups={[{
                label: 'Texture draft',
                actions: [
                  {
                    label: 'Save',
                    title: busy ? 'Saving…' : 'Save',
                    primary: true,
                    large: true,
                    disabled: !dirty || busy,
                    onClick: () => { void draft?.save?.(); },
                    icon: <IconSave width={20} height={20} />,
                    help: helpProps('texture.apply', dirty ? null : 'No texture draft changes.'),
                  },
                  onSaveAs ? {
                    label: SAVE_AS_LABEL,
                    large: true,
                    disabled: busy || savingAs,
                    onClick: () => { void runSaveAs(); },
                    icon: <IconSaveAs width={20} height={20} />,
                    help: helpProps('texture.saveAs'),
                  } : null,
                  {
                    label: 'Undo',
                    large: true,
                    disabled: !draft?.canUndo || busy,
                    onClick: () => draft?.undo?.(),
                    icon: <IconUndo width={20} height={20} />,
                  },
                  {
                    label: 'Redo',
                    large: true,
                    disabled: !draft?.canRedo || busy,
                    onClick: () => draft?.redo?.(),
                    icon: <IconRedo width={20} height={20} />,
                  },
                  {
                    label: 'Revert',
                    disabled: !dirty || busy,
                    onClick: () => draft?.revert?.(),
                    icon: <IconCancel />,
                    help: helpProps('texture.reset', dirty ? null : 'No texture draft changes.'),
                  },
                ],
              }]}
            />
            <CollapsibleGroupToolbar
              mode="collapse"
              className="bb-collapse-group__actions bb-texture-editor__collapse-actions"
              collapseHelpProps={helpProps('details.collapseAll')}
            />
          </div>
          <p className="bb-muted">
            {dirty ? 'Unsaved changes · Ctrl+S' : 'Saved'}
          </p>

          <Collapsible title="Identity" storageKey="textureEditor.identity" defaultOpen>
            <div className="bb-asset-preview__title-row">
              <AssetThumbnail asset={asset} size={28} />
              <div>
                <div className="bb-asset-preview__name">{asset.name}</div>
                <div className="bb-muted">
                  texture · {asset.folder}
                  {multiCount > 1 ? ` · ${multiCount} selected` : ''}
                </div>
              </div>
            </div>
            <p className="bb-texture-inspector__summary bb-texture-editor__identity-summary">
              <span>{dimLabel}</span>
              <span>{format}</span>
              <span>{samplerBits.colorSpace}</span>
              <span>{alpha}</span>
              <span>{samplerBits.mipmaps}</span>
              <span>{compressed ? 'KTX2' : 'raw'}</span>
              <span title="GPU memory estimate (not a live query)">{formatBytes(gpuEstimate)}</span>
            </p>
            <dl className="bb-asset-preview__fields" data-asset-inspector-fields>
              <div><dt>ID</dt><dd>{asset.id}</dd></div>
              {asset.path && <div><dt>Path</dt><dd>{asset.path}</dd></div>}
              {(asset.tags || []).length > 0 && (
                <div><dt>Tags</dt><dd>{asset.tags.join(', ')}</dd></div>
              )}
              {asset.originalName && (
                <div><dt>Original</dt><dd>{asset.originalName}</dd></div>
              )}
              {Object.entries(asset.meta || {}).map(([key, value]) => {
                if (typeof value === 'object') return null;
                return (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{String(value)}</dd>
                  </div>
                );
              })}
            </dl>
          </Collapsible>

          <TextureInspector
            asset={asset}
            updateTextureMeta={updateTextureMeta}
            notify={notify}
            showPreview={false}
            onDraftChange={onDraftChange}
            categorized
            column
            categoryStoragePrefix="textureEditor."
            showFooterActions={false}
          />

          <div className="bb-texture-editor__sidebar-actions">
            <button
              type="button"
              className="bb-btn"
              onClick={() => viewApiRef.current?.resetView?.()}
              {...helpProps('details.textureEditor')}
            >
              Reset view
            </button>
            {onClose ? (
              <button
                type="button"
                className="bb-btn"
                onClick={onClose}
                {...helpProps('details.textureEditor')}
              >
                Close
              </button>
            ) : null}
          </div>
        </CollapsibleGroup>
      </aside>
    </div>
  );
}
