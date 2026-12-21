import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { resolveGenerationPixelSize } from '../aiAssets/generationFrame.js';
import { useImageEditView } from '../imageEdit/useImageEditView.js';
import { ParticleFlipbookAnimPreview } from './ParticleFlipbookAnimPreview.jsx';
import {
  normalizeOpenArtFlipbookSheet,
  openArtFlipbookTemplate,
  playbackOpenArtSheetForImage,
  scaleOpenArtEmitterStills,
  scaleOpenArtFlipbookGrid,
} from '../../particles/particleOpenArtJobs.js';

const MAX_DRAWN_CELLS = 1024;

/**
 * Grid preview and template size for the next OpenArt stills sheet or flipbook.
 * Size follows the current Aspect ratio / Resolution.
 * Left-drag pans and the mouse wheel zooms, same as the Edit Image preview.
 */
export function ParticleOpenArtFlipbookTemplate({
  columns,
  rows,
  aspectRatio,
  resolution,
  fps,
  kind = 'flipbook',
  previewUrl = null,
  previewSheet = null,
  disabled = false,
}) {
  const isEmitter = kind === 'emitter';
  const output = resolveGenerationPixelSize({ aspectRatio, resolution });
  const base = resolveGenerationPixelSize({ aspectRatio, resolution: '1K' });
  const [previewSize, setPreviewSize] = useState(null);
  const [displayControls, setDisplayControls] = useState(false);
  const fittedPreviewSheet = previewSheet && previewSize?.url === previewUrl
    ? playbackOpenArtSheetForImage(previewSheet, previewSize.width, previewSize.height)
    : previewSheet;
  const lockedPreview = Boolean(
    previewUrl
    && Number(fittedPreviewSheet?.columns) > 0
    && Number(fittedPreviewSheet?.rows) > 0,
  );
  const sheet = lockedPreview
    ? normalizeOpenArtFlipbookSheet({
      columns: fittedPreviewSheet.columns,
      rows: fittedPreviewSheet.rows,
      fps: fittedPreviewSheet.fps ?? fps,
      frameCount: fittedPreviewSheet.frameCount,
    })
    : isEmitter
      ? scaleOpenArtEmitterStills({
        columns,
        rows,
        width: output.width,
        height: output.height,
        baseWidth: base.width,
        baseHeight: base.height,
      })
      : scaleOpenArtFlipbookGrid({
        columns,
        rows,
        fps,
        width: output.width,
        height: output.height,
        baseWidth: base.width,
        baseHeight: base.height,
      });
  const templateOutput = lockedPreview && previewSize?.url === previewUrl
    ? previewSize
    : output;
  const template = openArtFlipbookTemplate({
    width: templateOutput.width,
    height: templateOutput.height,
    columns: sheet.columns,
    rows: sheet.rows,
    frameCount: sheet.frameCount,
  });
  const outputDiffers = template.outputWidth !== template.width
    || template.outputHeight !== template.height;
  const cellTotal = template.columns * template.rows;
  const drawCells = cellTotal <= MAX_DRAWN_CELLS && (displayControls || !previewUrl);
  const showViewControls = displayControls;
  const cellWord = template.frameCount === 1 ? 'cell' : 'cells';
  const stageRef = useRef(null);
  const sheetRef = useRef(null);
  const [metrics, setMetrics] = useState({
    frame: { width: 0, height: 0 },
    stage: { w: 0, h: 0 },
    ready: false,
  });
  const imageView = useImageEditView(stageRef, { ...metrics, enabled: showViewControls });
  const fitRef = useRef(imageView.fit);
  useLayoutEffect(() => {
    fitRef.current = imageView.fit;
  });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const sheetEl = sheetRef.current;
    if (!stage || !sheetEl) return undefined;
    const measure = () => {
      const box = stage.getBoundingClientRect();
      const width = sheetEl.offsetWidth;
      const height = sheetEl.offsetHeight;
      setMetrics({
        frame: { width, height },
        stage: { w: box.width, h: box.height },
        ready: width > 0 && height > 0 && box.width > 0 && box.height > 0,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(sheetEl);
    return () => observer.disconnect();
  }, [template.columns, template.rows, template.width, template.height, drawCells]);

  useEffect(() => {
    fitRef.current();
  }, [template.columns, template.rows, template.width, template.height, showViewControls]);

  return (
    <div
      className={`bb-particle-ai__template${disabled ? ' is-disabled' : ''}`}
      {...helpProps(isEmitter ? 'particle.openArtEmitterTemplate' : 'particle.openArtFlipbookTemplate')}
    >
      <div className="bb-particle-ai__template-head">
        <span className="bb-particle-ai__template-label">
          {isEmitter ? 'Sprite sheet template' : 'Flipbook template'}
        </span>
        <button
          type="button"
          className={`bb-btn bb-particle-ai__template-controls${displayControls ? ' is-on' : ''}`}
          aria-pressed={displayControls}
          disabled={disabled}
          onClick={() => setDisplayControls((current) => !current)}
          {...helpProps('particle.openArtDisplayControls')}
        >
          Display controls
        </button>
      </div>
      <div
        ref={stageRef}
        className={`bb-particle-ai__template-stage${showViewControls ? '' : ' is-locked'}`}
        onPointerDown={showViewControls ? imageView.onStagePointerDown : undefined}
      >
        <div
          ref={sheetRef}
          className={`bb-particle-ai__template-sheet${drawCells ? ' is-cells' : ''}${previewUrl ? ' is-preview' : ''}`}
          style={{
            aspectRatio: `${template.width} / ${template.height}`,
            '--cols': template.columns,
            '--rows': template.rows,
            '--sheet-w': template.width,
            '--sheet-h': template.height,
            transform: showViewControls
              ? `translate(${imageView.view.x}px, ${imageView.view.y}px) scale(${imageView.view.zoom})`
              : undefined,
          }}
          aria-hidden
        >
          {previewUrl ? (
            <img
              key={previewUrl}
              className="bb-particle-ai__template-image"
              src={previewUrl}
              alt=""
              onLoad={(event) => {
                const image = event.currentTarget;
                setPreviewSize({
                  url: previewUrl,
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                });
              }}
            />
          ) : null}
          {drawCells
            ? Array.from({ length: cellTotal }, (_, i) => {
              const used = i < template.frameCount;
              return (
                <span
                  key={i}
                  className={`bb-particle-ai__template-cell${used ? ' is-used' : ''}`}
                >
                  {previewUrl ? '' : (used ? i + 1 : '')}
                </span>
              );
            })
            : null}
        </div>
      </div>
      {!isEmitter && previewUrl ? (
        <ParticleFlipbookAnimPreview
          key={previewUrl}
          previewUrl={previewUrl}
          columns={template.columns}
          rows={template.rows}
          frameCount={template.frameCount}
          fps={sheet.fps}
        />
      ) : null}
      <p className="bb-particle-ai__template-size">
        {template.frameCount} {cellWord} · {template.width} × {template.height} px
      </p>
      <p className="bb-muted bb-particle-ai__template-meta">
        {template.columns} × {template.rows} · {template.cellWidth} × {template.cellHeight} px cells · {sheet.fps} fps
      </p>
      {outputDiffers ? (
        <p className="bb-muted bb-particle-ai__template-meta">
          OpenArt {resolution} {aspectRatio} outputs {template.outputWidth} × {template.outputHeight}. The sheet needs {template.width} × {template.height} so every cell is equal.
        </p>
      ) : null}
    </div>
  );
}
