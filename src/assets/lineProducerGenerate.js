/**
 * Deterministic Line Producer proposal generation.
 * Always starts from the scanned row, never from a previous proposal.
 */
import {
  LINE_PRODUCER_KIND_LABELS,
  lineProducerAssetRoot,
  lineProducerRootLocked,
  sameLineProducerRoot,
} from './lineProducerScan.js';
import {
  applyAffixes,
  describeAssetName,
  firstDescriptiveTag,
  formatAssetName,
  formatNumber,
  metadataFolderSegment,
  parseTrailingNumber,
  stripAffixes,
  stripTrailingNumber,
} from './lineProducerNaming.js';
import {
  normalizeLineProducerRules,
  validateLineProducerFolder,
} from './lineProducerRules.js';

function kindFolder(kind, row) {
  const labels = {
    texture: 'Textures',
    mesh: 'Meshes',
    material: 'Materials',
    prefab: 'Prefabs',
    audio: 'Sounds',
    video: 'Videos',
    particle: 'Particles',
  };
  const root = lineProducerAssetRoot(row) || row.contentRoot || 'Project Content';
  return `${root}/${labels[kind] || LINE_PRODUCER_KIND_LABELS[kind] || 'Misc'}`;
}

function keepFolderInRoot(row, folder, proposals) {
  if (sameLineProducerRoot(row.folder, folder)) return { folder, crossed: false };
  if (!lineProducerRootLocked(proposals?.[row.id], row)) return { folder, crossed: true };
  return {
    folder: row.folder,
    crossed: true,
    locked: true,
    reason: 'Kept the current folder. Unlock this asset to move it between Project Content and Engine Content.',
  };
}

function proposedFolderFor(row, rules, typeRule, proposals) {
  if (typeRule.preserveFolder) {
    return { folder: row.folder, reason: 'Kept the current folder.' };
  }
  let folder = typeRule.destinationFolder || row.folder || kindFolder(row.kind, row);
  const extras = [];
  if (rules.subfolders.byKind) extras.push(LINE_PRODUCER_KIND_LABELS[row.kind] || row.kind);
  if (rules.subfolders.byTag) {
    const tag = firstDescriptiveTag(row.tags);
    if (tag) extras.push(formatAssetName(tag, 'title'));
  }
  if (rules.subfolders.byProvider && row.provider) extras.push(row.provider);
  if (rules.subfolders.byMetadata) {
    const segment = metadataFolderSegment(row.asset?.meta);
    if (segment) extras.push(segment);
  }
  // The current folder may already end with these from an earlier pass.
  const nested = extras.join('/');
  if (nested && !`/${folder}`.toLowerCase().endsWith(`/${nested.toLowerCase()}`)) {
    folder = `${folder}/${nested}`;
  }
  const checked = validateLineProducerFolder(folder);
  if (!checked.ok) {
    return { folder: row.folder, reason: checked.error, invalid: true };
  }
  const rooted = keepFolderInRoot(row, checked.folder, proposals);
  if (rooted.locked) {
    return { folder: rooted.folder, reason: rooted.reason };
  }
  return {
    folder: rooted.folder,
    reason: extras.length
      ? `Proposed ${rooted.folder} from the folder rules.`
      : `Proposed ${rooted.folder}.`,
  };
}

/** Numbered drafts already had their number removed; stripping again would eat part of a date. */
function groupKey({ folder, baseName, numbering }) {
  const name = numbering ? String(baseName || '') : String(baseName || '').replace(/[_-]\d+$/, '');
  return `${String(folder || '').toLowerCase()}::${name.toLowerCase()}`;
}

function occupantEntries(drafts, registryAssets, scannedIds) {
  const extras = [];
  for (const asset of registryAssets || []) {
    if (!asset?.id || scannedIds.has(asset.id)) continue;
    extras.push({
      id: String(asset.id),
      kind: String(asset.kind || ''),
      currentName: String(asset.name || ''),
      baseName: String(asset.name || ''),
      proposedName: String(asset.name || ''),
      folder: String(asset.folder || ''),
      locked: true,
      assigned: null,
    });
  }
  return [...drafts, ...extras];
}

function applyGroupNumbering(entries, typeRules) {
  const groups = new Map();
  for (const entry of entries) {
    const key = groupKey(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.id.localeCompare(b.id));
    const numbered = list.filter((entry) => {
      const typeRule = typeRules[entry.kind];
      return !entry.locked && typeRule?.numbering?.enabled;
    });
    if (!numbered.length) continue;
    const pad = numbered[0] && typeRules[numbered[0].kind].numbering.pad;
    const start = numbered[0] && typeRules[numbered[0].kind].numbering.start;
    const used = new Set();
    for (const entry of list) {
      if (!entry.locked) continue;
      const taken = parseTrailingNumber(entry.baseName, pad)
        ?? parseTrailingNumber(entry.baseName, 2);
      if (taken != null) used.add(taken);
    }
    for (const entry of numbered) {
      if (entry.ownNumber != null && !used.has(entry.ownNumber)) {
        used.add(entry.ownNumber);
        entry.assigned = entry.ownNumber;
      }
    }
    let next = start;
    for (const entry of numbered) {
      if (entry.assigned != null) continue;
      while (used.has(next)) next += 1;
      used.add(next);
      entry.assigned = next;
      next += 1;
    }
    for (const entry of numbered) {
      if (entry.assigned == null) continue;
      const entryPad = typeRules[entry.kind].numbering.pad;
      entry.proposedName = `${entry.baseName}_${formatNumber(entry.assigned, entryPad)}`;
    }
  }
}

function draftForAiRow(row, rules, typeRule, override, proposals) {
  const { numbering } = typeRule;
  const bare = stripAffixes(String(override?.name || ''), typeRule.prefix, typeRule.suffix);
  const core = formatAssetName(bare, typeRule.namingFormat);
  const proposedName = applyAffixes(core, typeRule.prefix, typeRule.suffix);
  const ruled = proposedFolderFor(row, rules, typeRule, proposals);
  const configured = typeRule.preserveFolder || Boolean(typeRule.destinationFolder);
  const suggested = configured
    ? { ok: true, folder: ruled.folder }
    : validateLineProducerFolder(override?.folder || ruled.folder);
  const rooted = suggested.ok
    ? keepFolderInRoot(row, suggested.folder, proposals)
    : { folder: ruled.folder, locked: false };
  const folder = rooted.locked ? rooted.folder : (suggested.ok ? rooted.folder : ruled.folder);
  const reasons = [
    override?.reason || 'Used an AI suggestion from the existing metadata.',
    rooted.locked
      ? rooted.reason
      : (suggested.ok ? (configured ? ruled.reason : `Proposed ${folder}.`) : suggested.error),
  ];
  if (typeRule.namingFormat !== 'preserve') {
    reasons.push(`Applied ${typeRule.namingFormat} naming.`);
  }
  if (typeRule.prefix || typeRule.suffix) {
    reasons.push('Applied the type prefix and suffix.');
  }
  return {
    id: row.id,
    kind: row.kind,
    currentName: row.name,
    baseName: proposedName,
    proposedName,
    folder,
    locked: false,
    assigned: null,
    needsReview: !suggested.ok || Boolean(ruled.invalid),
    reason: reasons.filter(Boolean).join(' '),
    rule: override?.rule || 'Metadata AI',
    invalid: !suggested.ok || Boolean(ruled.invalid),
    numbering: numbering.enabled,
    ownNumber: null,
  };
}

function draftForRow(row, rules, typeRule, proposals) {
  if (!typeRule?.enabled) {
    return {
      id: row.id,
      kind: row.kind,
      currentName: row.name,
      baseName: row.name,
      proposedName: row.name,
      folder: row.folder,
      locked: true,
      assigned: null,
      needsReview: Boolean(row.needsReview),
      reason: 'Naming rules are disabled for this asset type.',
      rule: `${row.kind} (disabled)`,
      invalid: false,
    };
  }
  const { numbering } = typeRule;
  const unnumbered = numbering.enabled ? stripTrailingNumber(row.name, numbering.pad) : row.name;
  const described = describeAssetName(row, stripAffixes(unnumbered, typeRule.prefix, typeRule.suffix));
  // Set a sequence number aside first: left in place it hides the suffix, or formatting
  // glues it to the last word, and every later pass would add another one.
  const number = numbering.enabled ? parseTrailingNumber(described.core, numbering.pad) : null;
  const stem = number == null ? described.core : stripTrailingNumber(described.core, numbering.pad);
  const bare = stripAffixes(stem, typeRule.prefix, typeRule.suffix);
  const core = described.needsReview ? bare : formatAssetName(bare, typeRule.namingFormat);
  const proposedName = described.needsReview && !core
    ? row.name
    : applyAffixes(core || row.name, typeRule.prefix, typeRule.suffix);
  const folder = proposedFolderFor(row, rules, typeRule, proposals);
  const reasons = [described.reason, folder.reason].filter(Boolean);
  if (typeRule.namingFormat !== 'preserve') {
    reasons.push(`Applied ${typeRule.namingFormat} naming.`);
  }
  if (typeRule.prefix || typeRule.suffix) {
    reasons.push('Applied the type prefix and suffix.');
  }
  return {
    id: row.id,
    kind: row.kind,
    currentName: row.name,
    baseName: proposedName,
    proposedName,
    folder: folder.folder,
    locked: false,
    assigned: null,
    needsReview: Boolean(row.needsReview || described.needsReview || folder.invalid),
    reason: reasons.join(' '),
    rule: `${LINE_PRODUCER_KIND_LABELS[row.kind] || row.kind} rules`,
    invalid: Boolean(folder.invalid),
    numbering: numbering.enabled,
    ownNumber: ['current name', 'none'].includes(described.source) ? number : null,
  };
}

/**
 * @param {object[]} rows scanned Line Producer rows
 * @param {object} rules
 * Rows that are not being generated keep the name already proposed for them, so a
 * later Selected only pass cannot reuse a number or name that proposal holds.
 * A manual edit is kept the same way unless `replaceManual` is set.
 * `overrides` maps asset id to an already validated AI core name and folder.
 * Those rows still go through the type prefix, naming format, and numbering.
 * @param {{ ids?: string[] | null, registryAssets?: object[], proposals?: object, replaceManual?: boolean, overrides?: Record<string, { name: string, folder?: string, reason?: string }> }} [opts]
 * @returns {Record<string, object>}
 */
export function generateLineProducerProposals(rows, rules, {
  ids = null,
  registryAssets = [],
  proposals = {},
  replaceManual = false,
  overrides = null,
} = {}) {
  const normalized = normalizeLineProducerRules(rules);
  const wanted = ids ? new Set(ids) : null;
  const drafts = [];
  const held = [];
  for (const row of rows || []) {
    const typeRule = normalized.types[row.kind];
    const proposal = proposals?.[row.id];
    const generating = !wanted || wanted.has(row.id);
    const keepManual = generating && proposal?.manual === true && !replaceManual;
    if (!generating || keepManual) {
      const name = String(proposal?.proposedName ?? row.name ?? '');
      const folder = String(proposal?.proposedFolder ?? row.folder ?? '');
      drafts.push({
        id: row.id,
        kind: row.kind,
        currentName: row.name,
        baseName: name,
        proposedName: name,
        folder,
        locked: true,
        assigned: null,
        needsReview: Boolean(row.needsReview),
        reason: '',
        rule: '',
        invalid: false,
      });
      if (keepManual) held.push(row.id);
      continue;
    }
    const override = overrides?.[row.id];
    drafts.push(override && typeRule?.enabled
      ? draftForAiRow(row, normalized, typeRule, override, proposals)
      : draftForRow(row, normalized, typeRule, proposals));
  }

  const scannedIds = new Set((rows || []).map((row) => row.id));
  applyGroupNumbering(occupantEntries(drafts, registryAssets, scannedIds), normalized.types);

  const out = {};
  const keptManual = new Set(held);
  for (const draft of drafts) {
    if (keptManual.has(draft.id)) continue;
    if (wanted && !wanted.has(draft.id)) continue;
    const reasons = [draft.reason];
    if (draft.numbering) reasons.push('Applied numbering within matching names in the destination folder.');
    out[draft.id] = {
      proposedName: draft.proposedName,
      proposedFolder: draft.folder,
      manual: false,
      needsReview: Boolean(draft.needsReview),
      reason: reasons.filter(Boolean).join(' '),
      rule: draft.rule,
    };
  }
  return out;
}
