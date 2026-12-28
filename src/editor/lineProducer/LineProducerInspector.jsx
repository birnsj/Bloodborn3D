import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { proposalFor } from './lineProducerQuery.js';

function Field({ label, children }) {
  return (
    <label className="bb-lineprod__field">
      <span>{label}</span>
      {children}
    </label>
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
  if (!row) {
    return (
      <aside className="bb-lineprod__inspector" aria-label="Asset inspector">
        <p className="bb-lineprod__empty">Select an asset to inspect it.</p>
      </aside>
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
    <aside className="bb-lineprod__inspector" aria-label="Asset inspector">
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
      <div className="bb-lineprod__fields">
        <Field label="Asset ID">
          <input value={row.id} readOnly />
        </Field>
        <Field label="Current display name">
          <input value={row.name} readOnly />
        </Field>
        <Field label="Physical filename">
          <input value={row.filename} readOnly />
        </Field>
        <Field label="Content">
          <input value={row.contentRoot || ''} readOnly />
        </Field>
        <Field label="Current folder">
          <input value={row.folder} readOnly />
        </Field>
        <label className="bb-lineprod__field">
          <span>Lock to content root</span>
          <input
            type="checkbox"
            checked={proposal.rootLocked}
            aria-label="Lock this asset to its content root"
            onChange={(event) => onProposalChange(row.id, { rootLocked: event.target.checked })}
            {...helpProps('lineProducer.lock')}
          />
        </label>
        <Field label="Proposed display name">
          <input
            value={proposal.proposedName}
            aria-label="Inspector proposed display name"
            onChange={(event) => onProposalChange(row.id, { proposedName: event.target.value })}
          />
        </Field>
        <Field label="Proposed folder">
          <input
            value={proposal.proposedFolder}
            aria-label="Inspector proposed folder"
            onChange={(event) => onProposalChange(row.id, { proposedFolder: event.target.value })}
          />
        </Field>
        <Field label="Asset type">
          <input value={row.kindLabel} readOnly />
        </Field>
        <Field label="Tags">
          <input value={tags} readOnly />
        </Field>
        <Field label="Original import name">
          <input value={row.originalName} readOnly />
        </Field>
        {subject ? (
          <Field label="Subject">
            <input value={subject} readOnly />
          </Field>
        ) : null}
        {notes ? (
          <Field label="Notes">
            <textarea value={notes} readOnly rows={2} />
          </Field>
        ) : null}
        {row.provider ? (
          <Field label="Generation provider">
            <input value={row.provider} readOnly />
          </Field>
        ) : null}
        {row.prompt ? (
          <Field label="Original generation prompt">
            <textarea value={row.prompt} readOnly rows={3} />
          </Field>
        ) : null}
        <Field label="Suggestion source">
          <input value={suggestionSource(proposal)} readOnly />
        </Field>
        <Field label="Review status">
          <input value={reviewStatus} readOnly />
        </Field>
        <Field label="Recommendation reason">
          <textarea value={proposal.reason || ''} readOnly rows={2} />
        </Field>
        {proposal.visualReason ? (
          <Field label="Visual identification reason">
            <textarea value={proposal.visualReason} readOnly rows={2} />
          </Field>
        ) : null}
        {proposal.metadataName ? (
          <Field label="Metadata interpretation">
            <input value={proposal.metadataName} readOnly />
          </Field>
        ) : null}
        {proposal.visualName ? (
          <Field label="Visual interpretation">
            <input value={proposal.visualName} readOnly />
          </Field>
        ) : null}
        {proposal.conflictEvidence ? (
          <Field label="Conflicting evidence">
            <textarea value={proposal.conflictEvidence} readOnly rows={3} />
          </Field>
        ) : null}
        {proposal.conflictEvidence && proposal.metadataName ? (
          <button
            type="button"
            className="bb-btn"
            onClick={() => onChooseInterpretation?.(row.id, 'metadata')}
          >
            Use metadata interpretation
          </button>
        ) : null}
        {proposal.conflictEvidence && proposal.visualName ? (
          <button
            type="button"
            className="bb-btn"
            onClick={() => onChooseInterpretation?.(row.id, 'visual')}
          >
            Use visual interpretation
          </button>
        ) : null}
        <Field label="Rule responsible">
          <input value={proposal.rule || ''} readOnly />
        </Field>
        <Field label="Conflict">
          <textarea value={conflict?.issues?.join(' ') || ''} readOnly rows={2} />
        </Field>
        {conflict?.suggestedName ? (
          <button
            type="button"
            className="bb-btn"
            onClick={() => onProposalChange(row.id, { proposedName: conflict.suggestedName })}
          >
            Use numbered suffix
          </button>
        ) : null}
        <button
          type="button"
          className="bb-btn"
          onClick={() => onFindReferences(row.id)}
          {...helpProps('lineProducer.findReferences')}
        >
          Find References…
        </button>
      </div>
    </aside>
  );
}
