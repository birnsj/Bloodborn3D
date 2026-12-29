/**
 * Fit the workspace/tool strip to one row.
 * Labels stay while they fit. Otherwise every item except Level Editor and the
 * active workspace becomes an icon. Items that still do not fit move into the
 * overflow menu. Level Editor and the active workspace stay on the bar.
 */

export function sameWorkspaceNavFit(a, b) {
  if (a === b) return true;
  if (!a || !b || a.icons !== b.icons) return false;
  if (a.overflowIds.length !== b.overflowIds.length) return false;
  return a.overflowIds.every((id, i) => id === b.overflowIds[i]);
}

function rowWidth(items, gap) {
  return items.reduce((sum, item, index) => sum + item.width + (index ? gap : 0), 0);
}

/**
 * Choose which items move into the overflow menu.
 * `items` are in bar order. Widths are for the current label or icon mode.
 * Pinned items stay on the bar.
 */
export function pickWorkspaceNavOverflow(available, moreWidth, gap, items) {
  if (rowWidth(items, gap) <= available) return [];
  const budget = Math.max(0, available - moreWidth - gap);
  const overflow = [];
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const remain = items.filter((item) => !overflow.includes(item.id));
    if (rowWidth(remain, gap) <= budget) break;
    const item = items[i];
    if (item.pinned) continue;
    overflow.unshift(item.id);
  }
  return overflow;
}

function fits(nav) {
  return nav.scrollWidth <= nav.clientWidth + 1;
}

/**
 * Measure the live strip. Mutates classes and `hidden` so the next React
 * render can match the result. Call from useLayoutEffect.
 */
export function measureWorkspaceNavFit(nav) {
  if (!nav) return { icons: false, overflowIds: [] };
  const items = [...nav.querySelectorAll('[data-nav-item]')];
  const more = nav.querySelector('[data-nav-more]');
  const sep = nav.querySelector('[data-nav-sep]');

  items.forEach((el) => { el.hidden = false; });
  if (sep) sep.hidden = false;
  if (more) more.hidden = true;
  nav.classList.remove('is-icons');

  if (fits(nav)) return { icons: false, overflowIds: [] };

  nav.classList.add('is-icons');
  if (fits(nav)) return { icons: true, overflowIds: [] };

  if (more) more.hidden = false;
  const overflowIds = [];
  for (let i = items.length - 1; i >= 0 && !fits(nav); i -= 1) {
    const el = items[i];
    if (el.getAttribute('data-nav-pin') === '1') continue;
    el.hidden = true;
    overflowIds.unshift(el.getAttribute('data-nav-item'));
  }
  if (sep) {
    const anyTool = items.some((el) => el.getAttribute('data-nav-kind') === 'tool' && !el.hidden);
    sep.hidden = !anyTool;
  }
  return { icons: true, overflowIds };
}
