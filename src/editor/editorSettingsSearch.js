/**
 * Editor Settings search: match a query against labels, hints, and keywords.
 */

/** Case-insensitive match of search query against label/hint/extra terms. */
export function settingsTextMatch(query, ...parts) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return parts.some((part) => String(part || '').toLowerCase().includes(q));
}

/** When the category title matches, show every row; otherwise filter rows by the query. */
export function categoryRowQuery(searchQuery, title, ...extra) {
  if (settingsTextMatch(searchQuery, title, ...extra)) return '';
  return searchQuery;
}
