/** Plain DOM loading bar and Start gate for the standalone player and the Play window. No React. */

export const PLAYER_START_LABEL = 'Click or press a key to start';

export function createPlayerBootOverlay(doc = document) {
  const root = doc.getElementById('boot');
  const title = doc.getElementById('boot-title');
  const label = doc.getElementById('boot-label');
  const track = doc.getElementById('boot-track');
  const fill = doc.getElementById('boot-fill');
  let startWait = null;

  function update(progress) {
    if (!root) return;
    const percent = Math.round((progress?.fraction || 0) * 100);
    root.hidden = false;
    root.dataset.ready = 'false';
    root.setAttribute('aria-busy', 'true');
    if (title) title.textContent = 'Loading';
    if (label) label.textContent = progress?.label || 'Loading…';
    if (track) {
      track.hidden = false;
      track.setAttribute('aria-valuenow', String(percent));
    }
    if (fill) fill.style.width = `${percent}%`;
  }

  function showStart() {
    if (!root) return;
    root.hidden = false;
    root.dataset.ready = 'true';
    root.setAttribute('aria-busy', 'false');
    if (title) title.textContent = 'Ready';
    if (label) label.textContent = PLAYER_START_LABEL;
    if (track) track.hidden = true;
  }

  function waitForStart() {
    if (startWait) return startWait;
    const win = doc.defaultView;
    if (!win || typeof win.addEventListener !== 'function') {
      return Promise.resolve();
    }
    startWait = new Promise((resolve) => {
      const finish = (event) => {
        if (event?.type === 'keydown' && event.repeat) return;
        // The start press is not a game action: keep Space from jumping and R from reloading.
        event?.stopPropagation?.();
        win.removeEventListener('pointerdown', finish, true);
        win.removeEventListener('keydown', finish, true);
        startWait = null;
        resolve();
      };
      win.addEventListener('pointerdown', finish, true);
      win.addEventListener('keydown', finish, true);
    });
    return startWait;
  }

  function hide() {
    if (!root) return;
    root.hidden = true;
    root.dataset.ready = 'false';
    root.setAttribute('aria-busy', 'false');
  }

  return { update, showStart, waitForStart, hide };
}
