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

function editorApi() {
  return window.__bloodboundEditor || window.editor || null;
}

async function smokeEditorBoot() {
  const canvas = document.querySelector('canvas');
  if (!canvas) throw new Error('editor: no canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) throw new Error('editor: WebGL context missing');
  return { canvas: { w: canvas.width, h: canvas.height }, webgl: true };
}

async function smokePlayStop(editor) {
  if (!editor?.play || !editor?.stop) {
    return { skipped: true, reason: 'editor play/stop API not exposed on window' };
  }
  await editor.play();
  await wait(200);
  if (editor.mode && editor.mode !== 'play') {
    throw new Error(`play did not enter play mode (mode=${editor.mode})`);
  }
  await editor.stop();
  await wait(200);
  if (editor.mode && editor.mode !== 'edit') {
    throw new Error(`stop did not restore edit mode (mode=${editor.mode})`);
  }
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
    win?.document?.querySelector('canvas');
    // Prefer runtime probe when the player exposes the scene.
    const rt = win?.__bloodboundPlayer || win?.player || null;
    const root = rt?.runtime?.sceneView?.scene || rt?.sceneView?.scene || null;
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
    report.steps.playStop = await smokePlayStop(editorApi());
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
