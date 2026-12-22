/**
 * Files the dev server must never hand out over HTTP.
 *
 * Vite serves the whole project root, and setting `server.fs.deny` replaces its default list instead of
 * adding to it, so the defaults are repeated here. Any new place that stores a key or token goes in this list.
 * Server code still reads these files from disk; only HTTP access is refused.
 */
export const DEV_SERVER_FS_DENY = [
  // Vite 8 defaults.
  '.env',
  '.env.*',
  '*.{crt,pem,key,p12,pfx,cer,der}',
  '.npmrc',
  '.yarnrc.yml',
  '**/.git/**',
  // Project secrets. The leading * also covers atomic-write leftovers such as `..google-drive-tokens.json.1.tmp`.
  '*.google-drive-*',
  '*.meshy-credentials*',
  '**/.editor-local/**',
  '**/.tripo-mcp/**',
  '**/.tripo/**',
];
