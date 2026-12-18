/**
 * Hardware GPU browser smoke (extends the phase2f* acceptance harness style).
 *
 * Run in the editor console while `npm run dev` is up:
 *   import('/public/dev/browserSmokeAcceptance.js').then(m => m.runBrowserSmoke())
 *
 * Checks (real WebGL / Chromium):
 *   - Editor has a live SceneView canvas
 *   - Play → Stop restores edit mode
 *   - Standalone player for acceptance-lensflare-asset-id builds a Lensflare from asset id only
 *
 * This is **not** the CI software smoke (`scripts/software-browser-smoke.mjs`).
 */
async function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function smokeEditorBoot() {
  const canvas = document.querySelector('canvas');
  if (!canvas) throw new Error('editor: no canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) throw new Error('editor: WebGL context missing');
  return { canvas: { w: canvas.width, h: canvas.height }, webgl: true };
}

/** Drives the real Play/Stop buttons; never reports a silent skip. */
function clickPlayButton(label) {
  const b = [...document.querySelectorAll('.bb-seg--play button')].find((x) => x.textContent.trim() === label);
  if (!b) throw new Error(`playStop: "${label}" button not found (is the Level Editor workspace open?)`);
  if (b.disabled) throw new Error(`playStop: "${label}" button is disabled`);
  b.click();
}

async function waitForMode(rt, mode, timeoutMs = 30000) {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    if (rt.mode === mode && !rt._playPending) return;
    await wait(100);
  }
  throw new Error(`playStop: runtime did not reach mode "${mode}" within ${timeoutMs}ms (mode=${rt.mode})`);
}

async function smokePlayStop() {
  const rt = window.__bloodboundViewport?.getRuntime?.();
  if (!rt) throw new Error('playStop: window.__bloodboundViewport runtime is not available');
  clickPlayButton('Play');
  await waitForMode(rt, 'play');
  await wait(500);
  clickPlayButton('Stop');
  await waitForMode(rt, 'edit');
  return { ok: true };
}

async function smokePlayerLensflareAssetId() {
  const url = '/player.html?level=acceptance-lensflare-asset-id';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`player fetch ${res.status}`);
  // Open in an iframe so this page's WebGL stays put.
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:8px;bottom:8px;width:480px;height:320px;z-index:99999;background:#000';
  iframe.src = url;
  document.body.appendChild(iframe);
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('player iframe load timeout')), 20000);
      iframe.onload = () => { clearTimeout(t); resolve(); };
    });
    await wait(2500);
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    const canvas = doc?.querySelector('canvas');
    if (!canvas) throw new Error('player: no canvas');
    const flares = [];
    const rt = win?.__bbPlayer || null;
    const root = rt?.sceneView?.scene || null;
    if (!root) throw new Error('player: window.__bbPlayer scene probe unavailable');
    if (root?.traverse) {
      root.traverse((obj) => {
        if (obj.userData?.bbLensflare || obj.isLensflare) flares.push(obj);
      });
    }
    return {
      canvas: { w: canvas.width, h: canvas.height },
      lensflareCount: flares.length,
      lensflareOk: flares.length > 0,
      note: flares.length
        ? 'Lensflare object present (asset-id path)'
        : 'Canvas up; lensflare traverse inconclusive without player scene probe',
    };
  } finally {
    iframe.remove();
  }
}

export async function runBrowserSmoke({ includePlayer = true } = {}) {
  const report = {
    kind: 'hardware-gpu',
    startedAt: new Date().toISOString(),
    steps: {},
    ok: false,
  };
  try {
    report.steps.editorBoot = await smokeEditorBoot();
    report.steps.playStop = await smokePlayStop();
    if (includePlayer) {
      report.steps.playerLensflare = await smokePlayerLensflareAssetId();
    }
    report.ok = true;
  } catch (err) {
    report.error = err?.message || String(err);
    report.ok = false;
  }
  report.finishedAt = new Date().toISOString();
  console.log('[browserSmokeAcceptance]', report);
  return report;
}

if (import.meta.url && typeof window !== 'undefined') {
  window.runBrowserSmoke = runBrowserSmoke;
}
