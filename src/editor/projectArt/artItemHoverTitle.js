/**
 * Native `title` tooltip text for Project Art gallery tiles.
 * @param {object|null|undefined} item
 * @returns {string}
 */
export function formatArtItemHoverTitle(item) {
  if (!item || typeof item !== 'object') return '';
  const lines = [];
  const title = String(item.title || '').trim() || 'Untitled';
  lines.push(title);

  const path = String(item.relativePath || '').trim();
  if (path && path !== title) lines.push(path);

  const tags = Array.isArray(item.tags)
    ? item.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  if (tags.length) lines.push(`Tags: ${tags.join(', ')}`);

  const desc = String(item.description || '').trim();
  if (desc) {
    lines.push(desc.length > 140 ? `${desc.slice(0, 137)}…` : desc);
  }

  const bits = [];
  if (item.favorite) bits.push('Favorite');
  const rating = Number(item.rating) || 0;
  if (rating > 0) bits.push(`${rating}/5`);
  if (bits.length) lines.push(bits.join(' · '));

  return lines.join('\n');
}

/** Single-line accessible name from the same metadata (for aria-label). */
export function formatArtItemAriaLabel(item) {
  return formatArtItemHoverTitle(item).replace(/\n+/g, ', ');
}
