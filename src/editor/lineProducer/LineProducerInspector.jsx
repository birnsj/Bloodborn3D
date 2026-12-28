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

export function LineProducerInspector({
  row,
  proposals,
  conflict,
  materialDefs,
  prefabDefs,
  registry,
  onProposalChange,
  onFindReferences,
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

  return (
    <aside className="bb-lineprod__inspector" aria-label="Asset inspector">
      <div className="bb-lineprod__preview">
        <AssetThumbnail asset={catalog} size={96} />
      </div>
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
        <Field label="Current folder">
          <input value={row.folder} readOnly />
        </Field>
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
          <input
            value={proposal.manual
              ? 'Manual edit'
              : proposal.rule === 'AI suggestion'
                ? 'AI'
                : proposal.rule
                  ? 'Rules'
                  : 'Unchanged'}
            readOnly
          />
        </Field>
        <Field label="Recommendation reason">
          <textarea value={proposal.reason || ''} readOnly rows={2} />
        </Field>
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
