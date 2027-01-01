/**
 * Public URL for a registry-relative asset path.
 * Runtime-safe: no fetch, no editor API, no Three.js.
 */
export function publicAssetUrl(relPath) {
  if (!relPath) return null;
  if (relPath.startsWith('http') || relPath.startsWith('/') || relPath.startsWith('blob:')) {
    return relPath;
  }
  return `/assets/${relPath.replace(/^assets\//, '')}`;
}
