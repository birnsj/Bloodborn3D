import { useEffect, useRef } from 'react';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { proposalFor } from './lineProducerQuery.js';

function Field({ label, children }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      {children}
    </label>
  );
}

function ReadField({ label, value, rows = 0 }) {
  return (
    <Field label={label}>
      {rows ? (
        <textarea className="bb-input bb-lineprod__textarea" value={value} readOnly rows={rows} />
      ) : (
        <input className="bb-input" value={value} readOnly />
      )}
    </Field>
  );
}

function suggestionSource(proposal) {
  if (proposal.manual) return 'Manual edit';
  if (proposal.rule === 'Visual AI') return 'Visual AI';
  if (proposal.rule === 'Metadata AI' || proposal.rule === 'AI suggestion') return 'Metadata AI';
  if (proposal.rule) return 'Rules';
  return 'Unchanged';
}

export function LineProducerInspector({
  row,
  proposals,
  conflict,
  materialDefs,
  prefabDefs,
  registry,
  previewSize = 96,
  onProposalChange,
  onFindReferences,
  onChooseInterpretation,
}) {
  const ref = useRef(null);
  const rowId = row?.id || null;

  // The inspector sits below the generation sections, so bring a newly picked asset into view.
  useEffect(() => {
    const section = ref.current;
    const sidebar = section?.closest('.bb-lineprod__sidebar');
    if (!rowId || !sidebar) return;
    const chrome = sidebar.querySelector('.bb-editor-identity')?.offsetHeight || 0;
    const actions = sidebar.querySelector('.bb-lineprod__sidebar-toolbar')?.offsetHeight || 0;
    sidebar.scrollTop = Math.max(0, section.offsetTop - chrome - actions - 6);
  }, [rowId]);

  if (!row) {
    return (
      <div ref={ref} className="bb-lineprod__inspector" role="region" aria-label="Asset inspector">
        <p className="bb-muted bb-lineprod__empty">Select an asset to inspect it.</p>
      </div>
    );
  }

  const proposal = proposalFor(row, proposals);
  const catalog = toCatalogAsset(row.asset, materialDefs?.[row.id] || null, {
    registry,
    prefabDef: prefabDefs?.[row.id] || null,
  });
  const tags = row.tags?.length ? row.tags.join(', ') : '';
  const meta = row.asset?.meta || row.meta || {};
  const subject = String(meta.subject || meta.title || '').trim();
  const notes = String(meta.notes || meta.note || meta.description || '').trim();
  const reviewStatus = proposal.needsReview || row.needsReview ? 'Needs review' : 'Ready';

  return (
    <div ref={ref} className="bb-lineprod__inspector" role="region" aria-label="Asset inspector">
      <Collapsible title="Asset" storageKey="lineProducer.section.asset">
        <div className="bb-lineprod__previews">
          <div className="bb-lineprod__preview">
            <AssetThumbnail asset={catalog} size={previewSize} />
          </div>
          {proposal.previewUrl ? (
            <div className="bb-lineprod__preview-used">
              <span>Preview used for identification</span>
              <img src={proposal.previewUrl} alt="" />
              {proposal.previewSource ? <span>{proposal.previewSource}</span> : null}
            </div>
          ) : null}
        </div>
        <ReadField label="Current display name" value={row.name} />
        <ReadField label="Current folder" value={row.folder} />
        <Field label="Proposed display name">
          <input
            className="bb-input"
            value={proposal.proposedName}
            aria-label="Inspector proposed display name"
            onChange={(event) => onProposalChange(row.id, { proposedName: event.target.value })}
          />
        </Field>
        <Field label="Proposed folder">
          <input
            className="bb-input"
            value={proposal.proposedFolder}
            aria-label="Inspector proposed folder"
            onChange={(event) => onProposalChange(row.id, { proposedFolder: event.target.value })}
          />
        </Field>
        <label className="bb-field bb-field--check">
          <input
            type="checkbox"
            checked={proposal.rootLocked}
            aria-label="Lock this asset to its content root"
            onChange={(event) => onProposalChange(row.id, { rootLocked: event.target.checked })}
            {...helpProps('lineProducer.lock')}
          />
          <span>Lock to content root</span>
        </label>
        <div className="bb-lineprod__row-actions">
          <button
            type="button"
            className="bb-btn"
            onClick={() => onFindReferences(row.id)}
            {...helpProps('lineProducer.findReferences')}
          >
            Find References…
          </button>
        </div>
      </Collapsible>

      <Collapsible title="Review" storageKey="lineProducer.section.review">
        <ReadField label="Suggestion source" value={suggestionSource(proposal)} />
        <ReadField label="Review status" value={reviewStatus} />
        <ReadField label="Recommendation reason" value={proposal.reason || ''} rows={2} />
        {proposal.visualReason ? (
          <ReadField label="Visual identification reason" value={proposal.visualReason} rows={2} />
        ) : null}
        {proposal.metadataName ? <ReadField label="Metadata interpretation" value={proposal.metadataName} /> : null}
        {proposal.visualName ? <ReadField label="Visual interpretation" value={proposal.visualName} /> : null}
        {proposal.conflictEvidence ? (
          <>
            <ReadField label="Conflicting evidence" value={proposal.conflictEvidence} rows={3} />
            <div className="bb-lineprod__row-actions">
              {proposal.metadataName ? (
                <button type="button" className="bb-btn" onClick={() => onChooseInterpretation?.(row.id, 'metadata')}>
                  Use metadata interpretation
                </button>
              ) : null}
              {proposal.visualName ? (
                <button type="button" className="bb-btn" onClick={() => onChooseInterpretation?.(row.id, 'visual')}>
                  Use visual interpretation
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        <ReadField label="Rule responsible" value={proposal.rule || ''} />
        <ReadField label="Conflict" value={conflict?.issues?.join(' ') || ''} rows={2} />
        {conflict?.suggestedName ? (
          <div className="bb-lineprod__row-actions">
            <button
              type="button"
              className="bb-btn"
              onClick={() => onProposalChange(row.id, { proposedName: conflict.suggestedName })}
            >
              Use numbered suffix
            </button>
          </div>
        ) : null}
      </Collapsible>

      <Collapsible title="Details" storageKey="lineProducer.section.details" defaultOpen={false}>
        <ReadField label="Asset ID" value={row.id} />
        <ReadField label="Physical filename" value={row.filename} />
        <ReadField label="Content" value={row.contentRoot || ''} />
        <ReadField label="Asset type" value={row.kindLabel} />
        <ReadField label="Tags" value={tags} />
        <ReadField label="Original import name" value={row.originalName} />
        {subject ? <ReadField label="Subject" value={subject} /> : null}
        {notes ? <ReadField label="Notes" value={notes} rows={2} /> : null}
        {row.provider ? <ReadField label="Generation provider" value={row.provider} /> : null}
        {row.prompt ? <ReadField label="Original generation prompt" value={row.prompt} rows={3} /> : null}
      </Collapsible>
    </div>
  );
}
