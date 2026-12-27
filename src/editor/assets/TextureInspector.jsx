import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraftUndo } from '../useDraftUndo.js';
import {
  TEXTURE_COLOR_SPACES,
  TEXTURE_MAG_FILTERS,
  TEXTURE_MIN_FILTERS,
  TEXTURE_WRAP_MODES,
  describeSampler,
  estimateTextureGpuBytes,
  formatBytes,
  isCompressedTextureMeta,
  isCompressedTexturePath,
  normalizeTextureSampler,
  normalizeTextureTransform,
  validateTextureSampler,
} from '../../assets/textureSampling.js';
import { TexturePreviewCanvas } from './TexturePreviewCanvas.jsx';
import { SkyImageToggle } from './SkyImageToggle.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';

/**
 * Batch 8 — Texture Asset Viewer inspector (sampling, transform, diagnostics).
 */
export function TextureInspector({
  asset,
  updateTextureMeta,
  notify,
  maxAnisotropy = 16,
  /** When false, preview is owned by the parent stage (avoids a second WebGL view). */
  showPreview = true,
  onDraftChange = null,
  /** Vertical Collapsible categories (Details panel / Texture Editor). */
  categorized = false,
  /** Single-column field layout (Texture Editor sidebar). */
  column = false,
  /** Prefix for Sampling/Transform Collapsible storage keys when categorized. */
  categoryStoragePrefix = 'details.asset.texture.',
  /** When false, parent owns Save/Revert (Texture Editor toolbar). */
  showFooterActions = true,
}) {
  const samplingKey = `${categoryStoragePrefix}sampling`;
  const transformKey = `${categoryStoragePrefix}transform`;
  const meta = asset?.meta || {};
  const compressed = isCompressedTextureMeta(meta) || isCompressedTexturePath(asset?.path);
  const [sampler, setSampler] = useState(() => normalizeTextureSampler(meta.sampler, { compressed }));
  const [transform, setTransform] = useState(() => normalizeTextureTransform(meta.transform));
  const history = useDraftUndo();
  const clearHistory = history.clear;
  const undoHistory = history.undo;
  const redoHistory = history.redo;
  const samplerRef = useRef(sampler);
  const transformRef = useRef(transform);
  useEffect(() => {
    samplerRef.current = sampler;
    transformRef.current = transform;
  }, [sampler, transform]);
  const draftSnap = () => ({ sampler: samplerRef.current, transform: transformRef.current });
  const [channelView, setChannelView] = useState('rgba');
  const [busy, setBusy] = useState(false);
  const [dims, setDims] = useState({
    width: Number(meta.width) || 0,
    height: Number(meta.height) || 0,
  });

  useEffect(() => {
    setSampler(normalizeTextureSampler(asset?.meta?.sampler, {
      compressed: isCompressedTextureMeta(asset?.meta) || isCompressedTexturePath(asset?.path),
    }));
    setTransform(normalizeTextureTransform(asset?.meta?.transform));
    setDims({
      width: Number(asset?.meta?.width) || 0,
      height: Number(asset?.meta?.height) || 0,
    });
    clearHistory();
  }, [asset?.id, asset?.updatedAt, asset?.meta, asset?.path, clearHistory]);

  const dirty = useMemo(() => {
    const a = normalizeTextureSampler(meta.sampler, { compressed });
    const b = normalizeTextureTransform(meta.transform);
    return JSON.stringify(a) !== JSON.stringify(sampler)
      || JSON.stringify(b) !== JSON.stringify(transform);
  }, [meta.sampler, meta.transform, sampler, transform, compressed]);

  const validation = useMemo(
    () => validateTextureSampler(sampler, { compressed }),
    [sampler, compressed],
  );

  const gpuEstimate = useMemo(() => estimateTextureGpuBytes({
    width: dims.width,
    height: dims.height,
    generateMipmaps: sampler.generateMipmaps,
    compressed,
    bytes: Number(meta.bytes) || 0,
  }), [dims, sampler.generateMipmaps, compressed, meta.bytes]);

  const applySampler = (partial) => {
    const next = normalizeTextureSampler({ ...samplerRef.current, ...partial }, { compressed });
    samplerRef.current = next;
    setSampler(next);
  };
  const applyTransform = (partial) => {
    const next = normalizeTextureTransform({ ...transformRef.current, ...partial });
    transformRef.current = next;
    setTransform(next);
  };
  const patchSampler = (partial) => {
    history.push(draftSnap());
    applySampler(partial);
  };
  const patchTransform = (partial) => {
    history.push(draftSnap());
    applyTransform(partial);
  };
  const undoDraft = useCallback(() => {
    const prev = undoHistory(draftSnap());
    if (!prev) return;
    samplerRef.current = prev.sampler;
    transformRef.current = prev.transform;
    setSampler(prev.sampler);
    setTransform(prev.transform);
  }, [undoHistory]);
  const redoDraft = useCallback(() => {
    const next = redoHistory(draftSnap());
    if (!next) return;
    samplerRef.current = next.sampler;
    transformRef.current = next.transform;
    setSampler(next.sampler);
    setTransform(next.transform);
  }, [redoHistory]);

  const onApply = useCallback(async () => {
    if (!updateTextureMeta || !asset?.id || !dirty) return;
    setBusy(true);
    try {
      const nextMeta = {
        sampler,
        transform,
      };
      if (dims.width > 0) nextMeta.width = dims.width;
      if (dims.height > 0) nextMeta.height = dims.height;
      await updateTextureMeta(asset.id, nextMeta);
      clearHistory();
      notify?.('Texture sampling saved');
    } catch (err) {
      notify?.(err.message || String(err));
      throw err;
    } finally {
      setBusy(false);
    }
  }, [updateTextureMeta, asset, sampler, transform, dims, notify, dirty, clearHistory]);

  const onReset = useCallback(() => {
    setSampler(normalizeTextureSampler(meta.sampler, { compressed }));
    setTransform(normalizeTextureTransform(meta.transform));
    clearHistory();
  }, [meta.sampler, meta.transform, compressed, clearHistory]);

  useEffect(() => {
    onDraftChange?.({
      sampler,
      transform,
      channelView,
      width: dims.width,
      height: dims.height,
      dirty,
      busy,
      save: onApply,
      revert: onReset,
      undo: undoDraft,
      redo: redoDraft,
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    });
  }, [
    sampler,
    transform,
    channelView,
    dims.width,
    dims.height,
    dirty,
    busy,
    onApply,
    onReset,
    undoDraft,
    redoDraft,
    history.canUndo,
    history.canRedo,
    onDraftChange,
  ]);

  const onImageProbe = useCallback((w, h) => {
    if (w > 0 && h > 0) setDims({ width: w, height: h });
  }, []);

  const summary = describeSampler(sampler);
  const format = meta.format || (asset?.path || '').split('.').pop() || '—';
  const alpha = meta.hasAlpha == null ? 'α?' : (meta.hasAlpha ? 'α' : 'opaque');
  const dimLabel = dims.width && dims.height ? `${dims.width}×${dims.height}` : '—';
  const compact = !showPreview;

  const fieldsetClass = 'bb-texture-inspector__fieldset';

  return (
    <div
      className={`bb-texture-inspector${compact ? ' bb-texture-inspector--compact' : ''}${column ? ' bb-texture-inspector--column' : ''}`}
      {...tutorialProps('texture.inspector')}
    >
      {showPreview ? (
        <TexturePreviewCanvas
          url={asset?.url || asset?.preview?.url}
          path={asset?.path}
          sampler={sampler}
          transform={transform}
          channelView={channelView}
          compressed={compressed}
          maxAnisotropy={maxAnisotropy}
          onProbeSize={onImageProbe}
        />
      ) : null}

      {/* Column (Texture Editor) keeps stats in Identity — avoid an orphan strip between sections. */}
      {!column ? (
        <>
          <p className="bb-texture-inspector__summary">
            <span>{dimLabel}</span>
            <span>{format}</span>
            <span>{summary.colorSpace}</span>
            <span>{alpha}</span>
            <span>{summary.mipmaps}</span>
            <span>{compressed ? 'KTX2' : 'raw'}</span>
            <span title="GPU memory estimate (not a live query)">{formatBytes(gpuEstimate)}</span>
          </p>
          {validation.warnings.length > 0 && (
            <ul className="bb-texture-inspector__warnings">
              {validation.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
        </>
      ) : null}

      {categorized ? (
        <div className={`bb-texture-inspector__categories${column ? ' bb-texture-inspector__categories--flat' : ''}`}>
          <Collapsible title="Sampling" storageKey={samplingKey} defaultOpen>
            {column && validation.warnings.length > 0 ? (
              <ul className="bb-texture-inspector__warnings">
                {validation.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            ) : null}
            <fieldset className={fieldsetClass} disabled={busy}>
              <SamplingFields
                assetId={asset.id}
                sampler={sampler}
                patchSampler={patchSampler}
                applySampler={applySampler}
                history={history}
                draftSnap={draftSnap}
                maxAnisotropy={maxAnisotropy}
                compressed={compressed}
              />
            </fieldset>
          </Collapsible>
          <Collapsible title="Transform" storageKey={transformKey} defaultOpen>
            <fieldset className={fieldsetClass} disabled={busy} {...helpProps('texture.transform')}>
              <TransformFields transform={transform} patchTransform={patchTransform} applyTransform={applyTransform} history={history} draftSnap={draftSnap} compressed={compressed} />
            </fieldset>
          </Collapsible>
        </div>
      ) : (
        <div className="bb-texture-inspector__grid">
          <fieldset className={fieldsetClass} disabled={busy}>
            <legend>Sampling</legend>
            <SamplingFields
              assetId={asset.id}
              sampler={sampler}
              patchSampler={patchSampler}
              applySampler={applySampler}
              history={history}
              draftSnap={draftSnap}
              maxAnisotropy={maxAnisotropy}
              compressed={compressed}
            />
          </fieldset>

          <fieldset className={fieldsetClass} disabled={busy} {...helpProps('texture.transform')}>
            <legend>Transform</legend>
            <TransformFields transform={transform} patchTransform={patchTransform} applyTransform={applyTransform} history={history} draftSnap={draftSnap} compressed={compressed} />
          </fieldset>
        </div>
      )}

      <SkyImageToggle
        asset={asset}
        dims={dims}
        busy={busy}
        updateTextureMeta={updateTextureMeta}
        notify={notify}
      />

      <div className="bb-texture-inspector__footer">
        <label className="bb-field" {...helpProps('texture.channel')}>
          <span className="bb-field__label">Channel</span>
          <select className="bb-select" value={channelView} onChange={(e) => setChannelView(e.target.value)}>
            <option value="rgba">RGBA</option>
            <option value="r">R</option>
            <option value="g">G</option>
            <option value="b">B</option>
            <option value="a">A</option>
          </select>
        </label>
        {showFooterActions ? (
          <div className="bb-texture-inspector__actions">
            <button
              type="button"
              className="bb-btn"
              disabled={!dirty || busy}
              onClick={() => { void onApply(); }}
              {...helpProps('texture.apply', dirty ? null : 'No texture draft changes.')}
            >
              Apply
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={busy || !dirty}
              onClick={onReset}
              {...helpProps('texture.reset')}
            >
              Reset
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One dropdown row in the editor's standard label-left / control-right layout. */
function SelectField({ label, value, options, onChange }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <select className="bb-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </label>
  );
}

/** Sampler rows, shared by the categorized and the older grid layout. */
function SamplingFields({ assetId, sampler, patchSampler, applySampler, history, draftSnap, maxAnisotropy, compressed }) {
  return (
    <>
      <SelectField label="Wrap S" value={sampler.wrapS} options={TEXTURE_WRAP_MODES} onChange={(wrapS) => patchSampler({ wrapS })} />
      <SelectField label="Wrap T" value={sampler.wrapT} options={TEXTURE_WRAP_MODES} onChange={(wrapT) => patchSampler({ wrapT })} />
      <SelectField label="Mag" value={sampler.magFilter} options={TEXTURE_MAG_FILTERS} onChange={(magFilter) => patchSampler({ magFilter })} />
      <SelectField label="Min" value={sampler.minFilter} options={TEXTURE_MIN_FILTERS} onChange={(minFilter) => patchSampler({ minFilter })} />
      <FieldMemoryScope owner={`texture:${assetId}`}>
      <DraftSliderField
        label="Aniso"
        fieldKey="texture.anisotropy"
        min={1}
        max={maxAnisotropy}
        step={1}
        value={sampler.anisotropy}
        onBegin={() => history.beginGesture(draftSnap())}
        onChange={(v) => applySampler({ anisotropy: v })}
        onCommit={() => history.commitGesture(draftSnap())}
        onCancel={() => {
          const before = history.cancelGesture();
          if (before) applySampler(before.sampler);
        }}
      />
      </FieldMemoryScope>
      <SelectField label="Color" value={sampler.colorSpace} options={TEXTURE_COLOR_SPACES} onChange={(colorSpace) => patchSampler({ colorSpace })} />
      <label className="bb-field">
        <span className="bb-field__label">Mipmaps</span>
        <input
          type="checkbox"
          checked={sampler.generateMipmaps}
          disabled={compressed}
          onChange={(e) => patchSampler({ generateMipmaps: e.target.checked })}
        />
      </label>
    </>
  );
}

/** UV transform rows, shared by the categorized and the older grid layout. */
function TransformFields({ transform, patchTransform, applyTransform, history, draftSnap, compressed }) {
  const scrub = (label, key, step) => (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <ScrubNumberInput
        step={step}
        value={transform[key]}
        onGestureStart={() => history.beginGesture(draftSnap())}
        onChange={(v) => patchTransform({ [key]: v })}
        onCommit={() => history.commitGesture(draftSnap())}
        onCancel={() => {
          const before = history.cancelGesture();
          if (before) applyTransform(before.transform);
        }}
      />
    </label>
  );
  return (
    <>
      {scrub('Rep U', 'repeatU', 0.1)}
      {scrub('Rep V', 'repeatV', 0.1)}
      {scrub('Off U', 'offsetU', 0.05)}
      {scrub('Off V', 'offsetV', 0.05)}
      {scrub('Rot °', 'rotation', 1)}
      {scrub('Ctr U', 'centerU', 0.05)}
      {scrub('Ctr V', 'centerV', 0.05)}
      <label className="bb-field">
        <span className="bb-field__label">Flip Y</span>
        <input
          type="checkbox"
          checked={transform.flipY}
          disabled={compressed}
          onChange={(e) => patchTransform({ flipY: e.target.checked })}
        />
      </label>
    </>
  );
}
