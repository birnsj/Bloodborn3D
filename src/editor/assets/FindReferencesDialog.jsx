import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { nodeReport } from '../../assets/assetDependencies.js';
import { useDraggableDialog } from '../../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { requestRevealAssetFolder } from './revealAssetFolder.js';

const KIND_LABEL = {
  texture: 'Texture', mesh: 'Mesh', material: 'Material', prefab: 'Prefab', particle: 'Particle',
  lensflare: 'Lens Flare', skybox: 'Skybox', controller: 'Controller', audio: 'Audio', video: 'Video',
  timeline: 'Timeline', level: 'Level', character: 'Character', animation: 'Animation',
  settings: 'Game Settings',
};

/** Characters, animations and Game Settings are not Content Browser assets: nothing to reveal. */
const REVEALABLE = (kind) => !['character', 'animation', 'settings'].includes(kind);

function kindLabel(node, fallbackId) {
  if (!node) return fallbackId?.startsWith('level-file:') ? 'Level file' : 'Unknown';
  if (node.kind === 'material' && node.isInstance) return 'Material Instance';
  return KIND_LABEL[node.kind] || node.kind;
}

function sitesLabel(row) {
  const what = row.labels.join(', ');
  return row.count > 1 ? `${what} ×${row.count}` : what;
}

function ReferenceRow({ row, onReveal }) {
  const name = row.node?.name || row.id.replace(/^level-file:/, '');
  const canReveal = row.node && REVEALABLE(row.node.kind);
  return (
    <li className={`bb-refs__row${row.soft ? ' is-soft' : ''}${row.missing ? ' is-missing' : ''}`}>
      {canReveal ? (
        <button
          type="button"
          className="bb-refs__name bb-refs__name--link"
          onClick={() => onReveal(row.id)}
          {...helpProps('assetRefs.reveal')}
        >
          {name}
        </button>
      ) : (
        <span className="bb-refs__name">{name}</span>
      )}
      <span className="bb-refs__kind">{kindLabel(row.node, row.id)}</span>
      <span className="bb-refs__via">
        {row.soft ? `Made from · ${sitesLabel(row)}` : sitesLabel(row)}
        {row.node?.scope === 'engine' ? ' · Engine' : ''}
      </span>
    </li>
  );
}

function Section({ title, count, empty, children }) {
  return (
    <section className="bb-refs__section">
      <h3 className="bb-refs__heading">
        {title}
        <span className="bb-refs__count">{count}</span>
      </h3>
      {count ? <ul className="bb-refs__list">{children}</ul> : <p className="bb-muted">{empty}</p>}
    </section>
  );
}

function summaryLine(report) {
  if (!report.node) return 'This asset is not in the project.';
  if (report.unused) return 'Not used by anything in this project.';
  if (!report.usageCount) return 'Opened or launched directly; nothing needs to reference it.';
  const places = report.usageSites === report.usageCount
    ? ''
    : ` in ${report.usageSites} place${report.usageSites === 1 ? '' : 's'}`;
  return `Used by ${report.usageCount} asset${report.usageCount === 1 ? '' : 's'}${places}.`;
}

/** Read-only window listing where one asset is used, what it uses, and what is missing. */
export function FindReferencesDialog({ state, onClose, onRefresh }) {
  const { dialogRef, headerDragProps } = useDraggableDialog(true);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (typeof document === 'undefined') return null;

  // The window is modal, so close it to let the Content Browser show the folder.
  const reveal = (id) => { onClose(); requestRevealAssetFolder(id); };
  const report = state.status === 'ready' ? nodeReport(state.index, state.assetId) : null;
  const node = report?.node;

  return createPortal(
    <div className="bb-dialog-root" role="presentation">
      <button type="button" className="bb-dialog-backdrop" aria-label="Close references" onClick={onClose} />
      <div
        ref={dialogRef}
        className="bb-dialog bb-dialog--wide bb-dialog--references"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-refs-title"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <div className="bb-asset-preview__header-text">
            <h2 id="bb-refs-title" className="bb-dialog__title">
              {node ? `References · ${node.name}` : 'References'}
            </h2>
            {node ? (
              <p className="bb-muted bb-asset-preview__header-sub">
                {kindLabel(node, node.id)}
                {node.folder ? ` · ${node.folder}` : ''}
              </p>
            ) : null}
          </div>
          <WindowCloseButton onClick={onClose} />
        </div>
        <div className="bb-dialog__body bb-refs">
          {state.status === 'loading' ? <p className="bb-muted">Reading project files…</p> : null}
          {state.status === 'error' ? <p className="bb-dialog__message">{state.error}</p> : null}
          {report ? (
            <>
              <p className="bb-refs__summary" data-testid="refs-summary">{summaryLine(report)}</p>
              {state.liveLevel ? (
                <p className="bb-muted">Includes unsaved changes in the open level “{state.liveLevel}”.</p>
              ) : null}
              {report.scopeWarnings.length ? (
                <p className="bb-refs__warn">
                  Engine Content should not depend on Project Content, but this asset uses{' '}
                  {report.scopeWarnings.map((w) => w.node?.name || w.id).join(', ')}.
                </p>
              ) : null}
              {report.missing.length ? (
                <Section title="Missing" count={report.missing.length} empty="">
                  {report.missing.map((row) => (
                    <ReferenceRow key={`m-${row.id}`} row={row} onReveal={reveal} />
                  ))}
                </Section>
              ) : null}
              <Section title="Used by" count={report.usedBy.length} empty="Nothing references this asset.">
                {report.usedBy.map((row) => (
                  <ReferenceRow key={`u-${row.id}`} row={row} onReveal={reveal} />
                ))}
              </Section>
              <Section title="Uses" count={report.uses.length} empty="This asset does not reference other assets.">
                {report.uses.map((row) => (
                  <ReferenceRow key={`d-${row.id}`} row={row} onReveal={reveal} />
                ))}
              </Section>
            </>
          ) : null}
        </div>
        <div className="bb-dialog__footer">
          <button type="button" className="bb-btn" onClick={onRefresh} {...helpProps('assetRefs.refresh')}>
            Refresh
          </button>
          <button type="button" className="bb-btn bb-btn--primary" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
