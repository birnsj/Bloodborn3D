/**
 * Size a Play popup so its client area matches the authored resolution.
 * window.open / resizeTo use outer size; title-bar chrome would otherwise
 * shrink the game below the preset (or leave a huge black shell on large monitors).
 */

/**
 * @param {Window} win
 * @param {number} clientW
 * @param {number} clientH
 * @returns {{ width: number, height: number }}
 */
export function outerSizeForClientArea(win, clientW, clientH) {
  const tw = Math.max(1, Math.round(Number(clientW) || 1));
  const th = Math.max(1, Math.round(Number(clientH) || 1));
  const innerW = Math.max(1, Math.round(Number(win?.innerWidth) || tw));
  const innerH = Math.max(1, Math.round(Number(win?.innerHeight) || th));
  const outerW = Math.max(innerW, Math.round(Number(win?.outerWidth) || innerW));
  const outerH = Math.max(innerH, Math.round(Number(win?.outerHeight) || innerH));
  const chromeW = Math.max(0, outerW - innerW);
  const chromeH = Math.max(0, outerH - innerH);
  // Fresh popups often report 0 chrome until laid out — use a modest Windows-like guess.
  const padW = chromeW > 0 ? chromeW : 16;
  const padH = chromeH > 0 ? chromeH : 70;
  return { width: tw + padW, height: th + padH };
}

/**
 * Resize so innerWidth/innerHeight approach the target client size.
 * @param {Window} win
 * @param {number} clientW
 * @param {number} clientH
 * @returns {boolean}
 */
export function resizePlayWindowToClient(win, clientW, clientH) {
  if (!win || typeof win.resizeTo !== 'function') return false;
  const tw = Math.max(1, Math.round(Number(clientW) || 1));
  const th = Math.max(1, Math.round(Number(clientH) || 1));
  try {
    const first = outerSizeForClientArea(win, tw, th);
    win.resizeTo(first.width, first.height);
    const chromeW = Math.max(0, (win.outerWidth || 0) - (win.innerWidth || 0));
    const chromeH = Math.max(0, (win.outerHeight || 0) - (win.innerHeight || 0));
    if (chromeW > 0 || chromeH > 0) {
      win.resizeTo(tw + chromeW, th + chromeH);
    }
    return true;
  } catch {
    return false;
  }
}

/** True when the shell is close enough to treat as the authored resolution. */
export function playWindowClientMatches(shellW, shellH, targetW, targetH, tol = 12) {
  return (
    Math.abs(shellW - targetW) <= tol
    && Math.abs(shellH - targetH) <= tol
  );
}
