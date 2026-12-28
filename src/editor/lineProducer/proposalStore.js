/**
 * Temporary Line Producer proposals. Nothing here is written to disk or the registry.
 * Keys are stable asset ids.
 */
import { defaultLineProducerRootLocked } from '../../assets/lineProducerScan.js';

const REVIEW_FIELDS = [
  'visualName',
  'visualFolder',
  'visualReason',
  'metadataName',
  'metadataReason',
  'conflictEvidence',
  'previewUrl',
  'previewSource',
];

function blankProposal(row) {
  return {
    proposedName: row.name,
    proposedFolder: row.folder,
    baseName: row.name,
    baseFolder: row.folder,
    rootLocked: defaultLineProducerRootLocked(row),
    manual: false,
    needsReview: Boolean(row.needsReview),
    reason: '',
    rule: '',
    visualName: '',
    visualFolder: '',
    visualReason: '',
    metadataName: '',
    metadataReason: '',
    conflictEvidence: '',
    previewUrl: '',
    previewSource: '',
  };
}

/**
 * The asset changed since the proposal was made. Keeping the old values would
 * propose undoing that change, so only fields the user actually edited survive.
 */
function rebase(proposal, row) {
  if (proposal.baseName === row.name && proposal.baseFolder === row.folder) return proposal;
  const blank = blankProposal(row);
  if (!proposal.manual) return blank;
  return {
    ...proposal,
    baseName: row.name,
    baseFolder: row.folder,
    proposedName: proposal.proposedName === proposal.baseName ? row.name : proposal.proposedName,
    proposedFolder: proposal.proposedFolder === proposal.baseFolder
      ? row.folder
      : proposal.proposedFolder,
  };
}

export function createProposalStore() {
  let proposals = {};
  const listeners = new Set();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const merge = (next, id, patch, manual) => {
    const current = next[id] || {};
    next[id] = {
      baseName: current.baseName,
      baseFolder: current.baseFolder,
      proposedName: patch.proposedName ?? current.proposedName,
      proposedFolder: patch.proposedFolder ?? current.proposedFolder,
      rootLocked: patch.rootLocked ?? current.rootLocked,
      // Callers spread the current proposal, which still has manual:false.
      // The explicit edit flag has to win, or Generate would replace the edit.
      manual: manual === true ? true : (patch.manual ?? current.manual === true),
      needsReview: patch.needsReview ?? current.needsReview === true,
      reason: patch.reason ?? current.reason ?? '',
      rule: patch.rule ?? current.rule ?? '',
    };
    for (const key of REVIEW_FIELDS) {
      next[id][key] = patch[key] ?? current[key] ?? '';
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return proposals;
    },
    setProposal(assetId, patch, { manual = true } = {}) {
      this.setMany([[assetId, patch]], { manual });
    },
    /** `[assetId, patch]` pairs applied as one change; a bulk edit copies the map once. */
    setMany(entries, { manual = true } = {}) {
      const next = { ...proposals };
      let changed = false;
      for (const [assetId, patch] of entries) {
        const id = String(assetId || '');
        if (!id) continue;
        merge(next, id, patch, manual);
        changed = true;
      }
      if (!changed) return;
      proposals = next;
      emit();
    },
    applyGenerated(generated, { replaceManual = false } = {}) {
      const next = { ...proposals };
      for (const [id, proposal] of Object.entries(generated || {})) {
        if (!replaceManual && next[id]?.manual) continue;
        const { baseName, baseFolder } = next[id] || {};
        // A conflict hold keeps a manual edit as it was.
        next[id] = {
          ...proposal,
          baseName,
          baseFolder,
          rootLocked: typeof next[id]?.rootLocked === 'boolean'
            ? next[id].rootLocked
            : proposal.rootLocked,
          manual: proposal.manual === true,
        };
      }
      proposals = next;
      emit();
    },
    seedFromRows(rows) {
      const next = { ...proposals };
      for (const row of rows || []) {
        next[row.id] = next[row.id] ? rebase(next[row.id], row) : blankProposal(row);
      }
      proposals = next;
      emit();
    },
    reset(rows) {
      const next = {};
      for (const row of rows || []) next[row.id] = blankProposal(row);
      proposals = next;
      emit();
    },
    clear() {
      proposals = {};
      emit();
    },
  };
}
