/**
 * Search, type filter, review tabs and column sorting for Line Producer rows.
 * Works on scan snapshots plus in-memory proposals. Does not touch the registry.
 */
import { lineProducerRootLocked } from '../../assets/lineProducerScan.js';

export function proposalFor(row, proposals) {
  const draft = proposals?.[row.id];
  return {
    proposedName: draft?.proposedName ?? row.name,
    proposedFolder: draft?.proposedFolder ?? row.folder,
    rootLocked: lineProducerRootLocked(draft, row),
    manual: draft?.manual === true,
    needsReview: draft?.needsReview === true || row.needsReview === true,
    reason: draft?.reason || '',
    rule: draft?.rule || '',
    visualName: draft?.visualName || '',
    visualFolder: draft?.visualFolder || '',
    visualReason: draft?.visualReason || '',
    metadataName: draft?.metadataName || '',
    metadataReason: draft?.metadataReason || '',
    conflictEvidence: draft?.conflictEvidence || '',
    previewUrl: draft?.previewUrl || '',
    previewSource: draft?.previewSource || '',
  };
}

export function rowHasProposal(row, proposals) {
  const next = proposalFor(row, proposals);
  return next.proposedName !== row.name || next.proposedFolder !== row.folder;
}

export function rowNeedsReview(row, proposals) {
  return Boolean(row.needsReview || proposals?.[row.id]?.needsReview);
}

export function rowStatus(row, proposals, conflicts = {}) {
  if (conflicts?.[row.id]) return 'conflict';
  if (rowHasProposal(row, proposals)) return 'proposed';
  if (rowNeedsReview(row, proposals)) return 'review';
  return 'unchanged';
}

export function statusLabel(status) {
  if (status === 'conflict') return 'Conflict';
  if (status === 'proposed') return 'Proposed change';
  if (status === 'review') return 'Needs review';
  return 'Unchanged';
}

function haystack(row, proposals) {
  const next = proposalFor(row, proposals);
  return [
    row.id,
    row.name,
    row.folder,
    row.contentRoot,
    row.kind,
    row.kindLabel,
    row.filename,
    row.originalName,
    next.proposedName,
    next.proposedFolder,
    ...(row.tags || []),
  ].join('\n').toLowerCase();
}

export function filterLineProducerRows(rows, {
  query = '',
  kind = '',
  root = '',
  tab = 'all',
  proposals = {},
  conflicts = {},
} = {}) {
  const needle = String(query || '').trim().toLowerCase();
  return (rows || []).filter((row) => {
    if (kind && row.kind !== kind) return false;
    if (root && row.contentRoot !== root) return false;
    if (needle && !haystack(row, proposals).includes(needle)) return false;
    const status = rowStatus(row, proposals, conflicts);
    if (tab === 'unchanged') return status === 'unchanged';
    if (tab === 'proposed') return status === 'proposed';
    if (tab === 'review') return rowNeedsReview(row, proposals);
    if (tab === 'conflicts') return Boolean(conflicts?.[row.id]);
    return true;
  });
}

export function sortLineProducerRows(rows, {
  key = 'name',
  direction = 'asc',
  proposals = {},
  conflicts = {},
} = {}) {
  const dir = direction === 'desc' ? -1 : 1;
  const list = [...(rows || [])];
  list.sort((a, b) => {
    const left = proposalFor(a, proposals);
    const right = proposalFor(b, proposals);
    let av;
    let bv;
    if (key === 'proposedName') {
      av = left.proposedName;
      bv = right.proposedName;
    } else if (key === 'proposedFolder') {
      av = left.proposedFolder;
      bv = right.proposedFolder;
    } else if (key === 'status') {
      av = rowStatus(a, proposals, conflicts);
      bv = rowStatus(b, proposals, conflicts);
    } else if (key === 'kind') {
      av = a.kindLabel || a.kind;
      bv = b.kindLabel || b.kind;
    } else if (key === 'contentRoot') {
      av = a.contentRoot;
      bv = b.contentRoot;
    } else if (key === 'folder') {
      av = a.folder;
      bv = b.folder;
    } else {
      av = a.name;
      bv = b.name;
    }
    const cmp = String(av || '').localeCompare(String(bv || '')) || a.id.localeCompare(b.id);
    return cmp * dir;
  });
  return list;
}

export function reviewTabCounts(rows, proposals = {}, conflicts = {}) {
  const list = rows || [];
  return {
    all: list.length,
    unchanged: list.filter((row) => rowStatus(row, proposals, conflicts) === 'unchanged').length,
    proposed: list.filter((row) => rowStatus(row, proposals, conflicts) === 'proposed').length,
    review: list.filter((row) => rowNeedsReview(row, proposals)).length,
    conflicts: list.filter((row) => conflicts?.[row.id]).length,
  };
}
