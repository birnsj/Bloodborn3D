/**
 * Browser client for the localhost Package Game API.
 */

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || res.statusText || 'Package Game request failed');
    err.code = data?.code || `HTTP_${res.status}`;
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export async function fetchPackageGameStatus() {
  return parseJson(await fetch('/api/package-game?action=status'));
}

export async function startPackageGame(outDir) {
  return parseJson(await fetch('/api/package-game?action=start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ outDir }),
  }));
}

/**
 * Start a package and poll until it finishes.
 * @param {string} outDir
 * @param {{ onProgress?: (status: object) => void, intervalMs?: number }} [opts]
 */
export async function runPackageGame(outDir, { onProgress, intervalMs = 300 } = {}) {
  onProgress?.(await startPackageGame(outDir));
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    const status = await fetchPackageGameStatus();
    onProgress?.(status);
    if (status.state === 'ok') return status;
    if (status.state === 'error') {
      const err = new Error(status.error || status.message || 'Package Game failed');
      err.code = 'PACKAGE_FAILED';
      err.payload = status;
      throw err;
    }
  }
}
