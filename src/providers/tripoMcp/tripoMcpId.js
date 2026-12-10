/** Tiny id helper for pure tool-arg builders (no crypto dependency in browser tests). */
export function newIdLike(prefix = 'id') {
  const rand = Math.random().toString(16).slice(2, 10)
    + Math.random().toString(16).slice(2, 10);
  return `${prefix}_${rand}`;
}
