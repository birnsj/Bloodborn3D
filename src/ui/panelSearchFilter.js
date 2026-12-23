/**
 * Hide collapsible sections that do not match a panel search query.
 * Call after the sections have rendered open.
 */

export function applyPanelSearchFilter(root, query) {
  if (!root) return;
  const needle = String(query || '').trim().toLowerCase();
  const matches = (el) => String(el?.textContent || '').toLowerCase().includes(needle);
  // A section found by its title keeps everything under it, sub-sections included.
  const insideTitleMatch = (section) => {
    for (let el = section.parentElement; el && el !== root; el = el.parentElement) {
      if (el.classList.contains('bb-collapse') && matches(el.querySelector(':scope > .bb-collapse__head'))) {
        return true;
      }
    }
    return false;
  };
  for (const section of root.querySelectorAll('.bb-collapse')) {
    section.hidden = Boolean(needle) && !matches(section) && !insideTitleMatch(section);
  }
}
