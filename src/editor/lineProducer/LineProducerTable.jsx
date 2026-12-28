import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import {
  proposalFor,
  rowStatus,
  statusLabel,
} from './lineProducerQuery.js';

const COLUMNS = [
  { key: 'name', label: 'Current name' },
  { key: 'folder', label: 'Current folder' },
  { key: 'kind', label: 'Type' },
  { key: 'proposedName', label: 'Proposed name' },
  { key: 'proposedFolder', label: 'Proposed folder' },
  { key: 'status', label: 'Status' },
];

export function LineProducerTable({
  rows,
  selectedIds,
  activeId,
  proposals,
  conflicts,
  sortKey,
  sortDir,
  materialDefs,
  prefabDefs,
  registry,
  onSort,
  onToggle,
  onToggleAll,
  onSelectRow,
  onProposalChange,
}) {
  const allSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id));

  return (
    <div className="bb-lineprod__table-wrap">
      <table className="bb-lineprod__table">
        <thead>
          <tr>
            <th className="bb-lineprod__check">
              <input
                type="checkbox"
                checked={allSelected}
                aria-label="Select all visible assets"
                onChange={(event) => onToggleAll(event.target.checked)}
              />
            </th>
            <th className="bb-lineprod__thumb-col">Preview</th>
            {COLUMNS.map((column) => (
              <th key={column.key} className={`bb-lineprod__col-${column.key}`}>
                <button
                  type="button"
                  className="bb-lineprod__sort"
                  onClick={() => onSort(column.key)}
                >
                  {column.label}
                  {sortKey === column.key ? (sortDir === 'desc' ? ' ↓' : ' ↑') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const proposal = proposalFor(row, proposals);
            const status = rowStatus(row, proposals, conflicts);
            const catalog = toCatalogAsset(row.asset, materialDefs?.[row.id] || null, {
              registry,
              prefabDef: prefabDefs?.[row.id] || null,
            });
            return (
              <tr
                key={row.id}
                className={`${row.id === activeId ? 'is-active' : ''} is-${status}`}
                onClick={() => onSelectRow(row.id)}
              >
                <td className="bb-lineprod__check" onClick={(event) => event.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selectedIds.has(row.id)}
                    aria-label={`Select ${row.name || row.id}`}
                    onChange={() => onToggle(row.id)}
                  />
                </td>
                <td className="bb-lineprod__thumb-col">
                  <AssetThumbnail asset={catalog} size={28} />
                </td>
                <td className="bb-lineprod__col-name" title={row.name}>{row.name}</td>
                <td className="bb-lineprod__col-folder" title={row.folder}>{row.folder}</td>
                <td className="bb-lineprod__col-kind">{row.kindLabel}</td>
                <td className="bb-lineprod__col-proposedName" onClick={(event) => event.stopPropagation()}>
                  <input
                    className="bb-lineprod__edit"
                    value={proposal.proposedName}
                    aria-label={`Proposed name for ${row.name || row.id}`}
                    onChange={(event) => onProposalChange(row.id, { proposedName: event.target.value })}
                  />
                </td>
                <td className="bb-lineprod__col-proposedFolder" onClick={(event) => event.stopPropagation()}>
                  <input
                    className="bb-lineprod__edit"
                    value={proposal.proposedFolder}
                    aria-label={`Proposed folder for ${row.name || row.id}`}
                    onChange={(event) => onProposalChange(row.id, { proposedFolder: event.target.value })}
                  />
                </td>
                <td className={`bb-lineprod__status is-${status}`}>
                  <span className="bb-lineprod__dot" aria-hidden="true" />
                  {statusLabel(status)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length ? (
        <p className="bb-lineprod__empty">No assets match this scan and filter.</p>
      ) : null}
    </div>
  );
}
