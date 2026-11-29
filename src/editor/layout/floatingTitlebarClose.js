/**
 * Inject a window × into Dockview floating titlebars (blank by default).
 * Closes every panel in that floating group.
 */

function closeFloatingGroupForTitlebar(api, titlebar) {
  if (!api?.groups?.length || !titlebar) return;
  const host = titlebar.closest('.dv-resize-container-with-titlebar')
    || titlebar.closest('.dv-resize-container')
    || titlebar.parentElement;
  if (!host) return;

  const groups = api.groups.filter((group) => {
    if (group?.api?.location?.type !== 'floating') return false;
    const el = group.element;
    return el && host.contains(el);
  });

  for (const group of groups) {
    try {
      group.api.close();
    } catch {
      const panels = [...(group.panels || [])];
      for (const panel of panels) {
        try {
          panel.api.close();
        } catch {
          /* ignore */
        }
      }
    }
  }
}

function ensureCloseButton(api, titlebar) {
  if (!titlebar || titlebar.querySelector('[data-bb-float-close]')) return;
  titlebar.classList.add('bb-floating-titlebar');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bb-window-close bb-floating-titlebar__close';
  btn.setAttribute('data-bb-float-close', '1');
  btn.title = 'Close';
  btn.setAttribute('aria-label', 'Close');
  btn.textContent = '×';
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeFloatingGroupForTitlebar(api, titlebar);
  });
  titlebar.appendChild(btn);
}

/**
 * @param {object} api dockview api
 * @param {ParentNode} rootEl dock host element
 * @returns {() => void} dispose
 */
export function attachFloatingTitlebarClose(api, rootEl) {
  if (!api || !rootEl?.querySelectorAll) {
    return () => {};
  }

  const scan = () => {
    rootEl.querySelectorAll('.dv-floating-titlebar').forEach((el) => {
      ensureCloseButton(api, el);
    });
  };

  const mo = typeof MutationObserver === 'function'
    ? new MutationObserver(scan)
    : null;
  mo?.observe(rootEl, { childList: true, subtree: true });
  scan();

  return () => {
    mo?.disconnect();
    rootEl.querySelectorAll('[data-bb-float-close]').forEach((btn) => {
      btn.remove();
    });
    rootEl.querySelectorAll('.bb-floating-titlebar').forEach((el) => {
      el.classList.remove('bb-floating-titlebar');
    });
  };
}

export { closeFloatingGroupForTitlebar as _closeFloatingGroupForTitlebarForTests };
