/**
 * Placement math for the Controllers camera-view window. Kept out of the component file so\n * the component file exports only components (fast refresh).\n */

/**
 * Keep a window inside its host. The host can shrink after the window was placed
 * (dock sash, panel toggles, window resize); without this the window hangs off the
 * edge until the next drag, when it snaps back.
 */
export function clampCameraViewPos(pos, host, panel) {
  const maxX = Math.max(8, host.clientWidth - panel.offsetWidth - 8);
  const maxY = Math.max(8, host.clientHeight - panel.offsetHeight - 8);
  const x = Math.max(8, Math.min(maxX, pos.x));
  const y = Math.max(8, Math.min(maxY, pos.y));
  return x === pos.x && y === pos.y ? pos : { x, y };
}
