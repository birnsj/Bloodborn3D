/**
 * Hook vertical mouse-wheel to overflowing horizontal bars.
 * Native overflow-x scrollbars stay on the bar; the wheel was not connected, so
 * clipped toolbar controls could not be reached without dragging the thin thumb.
 */

const OVERFLOW_SCROLL = new Set(['auto', 'scroll']);

export function horizontalWheelDelta(event) {
  if (!event || event.ctrlKey || event.metaKey) return 0;
  const dx = Number(event.deltaX) || 0;
  const dy = Number(event.deltaY) || 0;
  return Math.abs(dx) > Math.abs(dy) ? dx : dy;
}

export function isHorizontalScrollPort(el) {
  if (!el || el.nodeType !== 1) return false;
  const style = el.ownerDocument?.defaultView?.getComputedStyle?.(el);
  if (!style || !OVERFLOW_SCROLL.has(style.overflowX)) return false;
  if (el.scrollWidth <= el.clientWidth + 1) return false;
  const canScrollY = OVERFLOW_SCROLL.has(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
  return !canScrollY;
}

export function findHorizontalScrollPort(start) {
  let el = start;
  if (el && el.nodeType !== 1) el = el.parentElement;
  while (el && el !== el.ownerDocument?.body && el !== el.ownerDocument?.documentElement) {
    if (isHorizontalScrollPort(el)) return el;
    el = el.parentElement;
  }
  return null;
}

export function applyHorizontalWheel(el, event) {
  if (!el) return false;
  const delta = horizontalWheelDelta(event);
  if (!delta) return false;
  const max = Math.max(0, el.scrollWidth - el.clientWidth);
  const next = Math.min(max, Math.max(0, el.scrollLeft + delta));
  el.scrollLeft = next;
  return true;
}

export function isWheelFormControl(target) {
  const el = target?.nodeType === 1 ? target : target?.parentElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
}

export function onHorizontalBarWheel(event) {
  if (!event || event.defaultPrevented) return false;
  if (isWheelFormControl(event.target)) return false;
  const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
  if (target?.closest?.('[role="menu"], [role="listbox"]')) return false;
  const port = findHorizontalScrollPort(event.target);
  if (!port) return false;
  if (!applyHorizontalWheel(port, event)) return false;
  event.preventDefault();
  return true;
}

export function installHorizontalBarScroll(root = typeof window !== 'undefined' ? window : null) {
  if (!root?.addEventListener) return () => {};
  const onWheel = (event) => {
    onHorizontalBarWheel(event);
  };
  root.addEventListener('wheel', onWheel, { passive: false });
  return () => root.removeEventListener('wheel', onWheel);
}
