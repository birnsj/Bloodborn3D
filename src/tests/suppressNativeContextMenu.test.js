// @vitest-environment jsdom
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installSuppressNativeContextMenu } from '../core/suppressNativeContextMenu.js';

const root = join(process.cwd(), 'src');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('installSuppressNativeContextMenu', () => {
  /** @type {Array<() => void>} */
  const disposers = [];

  afterEach(() => {
    while (disposers.length) disposers.pop()?.();
  });

  it('prevents the native contextmenu default on document', () => {
    disposers.push(installSuppressNativeContextMenu(document));
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 10,
      clientY: 10,
    });
    const allowed = document.dispatchEvent(event);
    expect(allowed).toBe(false);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not stop other contextmenu listeners (custom menus still fire)', () => {
    disposers.push(installSuppressNativeContextMenu(document));
    let customHeard = false;
    const onCustom = () => {
      customHeard = true;
    };
    document.addEventListener('contextmenu', onCustom);
    try {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(customHeard).toBe(true);
    } finally {
      document.removeEventListener('contextmenu', onCustom);
    }
  });

  it('ref-counts install / dispose', () => {
    const a = installSuppressNativeContextMenu(document);
    const b = installSuppressNativeContextMenu(document);
    disposers.push(a, b);
    a();
    const mid = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.dispatchEvent(mid);
    expect(mid.defaultPrevented).toBe(true);
    b();
    // Fully disposed — a fresh listener-less dispatch is cancelable again.
    const after = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const allowed = document.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
    expect(allowed).toBe(true);
  });

  it('EditorContextMenuProvider installs the suppressor; openFromEvent stays', () => {
    const menu = readSrc('ui/contextMenu/EditorContextMenu.jsx');
    expect(menu).toContain('installSuppressNativeContextMenu');
    expect(menu).toContain('useEffect(() => installSuppressNativeContextMenu(), [])');
    expect(menu).toContain('openFromEvent');
    expect(menu).toContain('event.preventDefault?.()');
  });

  it('standalone player entries install the suppressor from core', () => {
    for (const rel of ['player/main.js', 'player/playWindowMain.js']) {
      const src = readSrc(rel);
      expect(src, rel).toContain("from '../core/suppressNativeContextMenu.js'");
      expect(src, rel).toContain('installSuppressNativeContextMenu()');
    }
  });
});
