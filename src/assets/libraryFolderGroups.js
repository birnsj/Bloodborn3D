/**
 * Auto-group library assets by Content Browser folder for Materials workspace panes.
 * Manual category sections can claim assets first; remaining assets become folder sections.
 */

/**
 * Flatten folder sections into loose item nodes; keep manual categories.
 * Used by Materials / Texture library “Show All” (no folder chrome).
 * @param {Array} nodes
 * @param {'material'|'texture'} itemKind
 */
export function flattenLibraryFolderNodes(nodes, itemKind = 'material') {
  const out = [];
  for (const node of nodes || []) {
    if (node?.kind === 'folder') {
      for (const asset of node.children || []) {
        out.push({ kind: itemKind, asset });
      }
      continue;
    }
    out.push(node);
  }
  return out;
}


/**
 * @param {object[]} assets
 * @param {Set<string>} claimedIds — already shown under a manual category
 * @param {Map<string, number>} orderIndex — itemOrder index for stable within-folder sort
 * @param {{ defaultFolder?: string, idPrefix?: string }} [opts]
 * @returns {Array<{ kind: 'folder', id: string, name: string, iconColor: null, children: object[] }>}
 */
export function buildFolderGroupNodes(assets, claimedIds, orderIndex, {
  defaultFolder = 'Assets',
  idPrefix = 'folder:',
} = {}) {
  const remaining = [];
  for (const asset of assets || []) {
    if (!asset?.id || claimedIds?.has(asset.id)) continue;
    remaining.push(asset);
  }

  remaining.sort((a, b) => {
    const ia = orderIndex?.has(a.id) ? orderIndex.get(a.id) : Number.MAX_SAFE_INTEGER;
    const ib = orderIndex?.has(b.id) ? orderIndex.get(b.id) : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  const byFolder = new Map();
  for (const asset of remaining) {
    const folder = String(asset.folder || defaultFolder).trim() || defaultFolder;
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder).push(asset);
  }

  return [...byFolder.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((folder) => ({
      kind: 'folder',
      id: `${idPrefix}${folder}`,
      name: folder,
      iconColor: null,
      children: byFolder.get(folder),
    }));
}
