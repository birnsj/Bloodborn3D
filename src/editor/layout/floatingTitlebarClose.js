/**
 * Shared chrome for Dockview floating windows:
 * - × in the upper-right of the floating titlebar
 * - move grip in the lower-left of the floating overlay
 *
 * Closing removes every panel in that floating group.
 * Dragging the lower-left grip moves the overlay (same units as the titlebar drag).
 */

function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

function floatingOverlayFor(titlebarOrHandle) {
  return titlebarOrHandle?.closest?.('.dv-resize-container-with-titlebar')
    || titlebarOrHandle?.closest?.('.dv-resize-container')
    || null;
}

function closeFloatingGroupForTitlebar(api, titlebar) {
  if (!api?.groups?.length || !titlebar) return;
  const host = floatingOverlayFor(titlebar) || titlebar.parentElement;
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

function ensureDragHandle(overlay) {
  if (!overlay || overlay.querySelector('[data-bb-float-drag]')) return;
  // Only overlays that are (or host) a floating titlebar.
  if (!overlay.querySelector?.('.dv-floating-titlebar')
    && !overlay.classList?.contains('dv-resize-container-with-titlebar')) {
    return;
  }

  const handle = document.createElement('div');
  handle.className = 'bb-floating-drag-handle';
  handle.setAttribute('data-bb-float-drag', '1');
  handle.title = 'Drag to move';
  handle.setAttribute('aria-label', 'Drag to move');
  handle.setAttribute('role', 'presentation');

  let drag = null;

  const onMove = (event) => {
    if (!drag) return;
    const left = drag.startLeft + (event.clientX - drag.startX);
    const top = drag.startTop + (event.clientY - drag.startY);
    overlay.style.left = `${left}px`;
    overlay.style.top = `${top}px`;
    // Drop bottom/right anchors so left/top stick after a custom drag.
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
  };

  const onUp = (event) => {
    if (!drag) return;
    drag = null;
    try { handle.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
  };

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const startLeft = parseCssPx(overlay.style?.left);
    const startTop = parseCssPx(overlay.style?.top);
    if (startLeft == null || startTop == null) return;
    event.preventDefault();
    event.stopPropagation();
    drag = {
      startX: event.clientX,
      startY: event.clientY,
      startLeft,
      startTop,
    };
    try { handle.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  });

  overlay.appendChild(handle);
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
      ensureDragHandle(floatingOverlayFor(el));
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
    rootEl.querySelectorAll('[data-bb-float-drag]').forEach((el) => {
      el.remove();
    });
    rootEl.querySelectorAll('.bb-floating-titlebar').forEach((el) => {
      el.classList.remove('bb-floating-titlebar');
    });
  };
}

export { closeFloatingGroupForTitlebar as _closeFloatingGroupForTitlebarForTests };
