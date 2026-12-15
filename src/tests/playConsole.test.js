// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createPlayConsole, parsePlayConsoleLine } from '../runtime/playConsole.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('playConsole', () => {
  it('parses verbs case-insensitively', () => {
    expect(parsePlayConsoleLine('  FPS  ')).toEqual({ verb: 'fps', args: [] });
    expect(parsePlayConsoleLine('help me')).toEqual({ verb: 'help', args: ['me'] });
    expect(parsePlayConsoleLine('')).toEqual({ verb: '', args: [] });
  });

  it('opens on demand and runs commands into the log', () => {
    const wrap = document.createElement('div');
    document.body.appendChild(wrap);
    const seen = [];
    const consoleUi = createPlayConsole({
      parent: wrap,
      onOpenChange: (open) => seen.push(open),
    });
    expect(consoleUi.el.dataset.testid).toBe('play-console');
    expect(consoleUi.isOpen()).toBe(false);
    expect(consoleUi.el.style.display).toBe('none');

    consoleUi.open();
    expect(consoleUi.isOpen()).toBe(true);
    expect(consoleUi.el.style.display).toBe('flex');
    expect(seen.at(-1)).toBe(true);

    consoleUi.setCommandHandler((line) => {
      if (parsePlayConsoleLine(line).verb === 'fps') return 'fps on';
      return `unknown: ${line}`;
    });
    consoleUi._runLine('fps');
    expect(consoleUi._logText()).toContain('> fps');
    expect(consoleUi._logText()).toContain('fps on');

    consoleUi.close();
    expect(consoleUi.isOpen()).toBe(false);
    expect(seen.at(-1)).toBe(false);
    consoleUi.dispose();
    expect(wrap.contains(consoleUi.el)).toBe(false);
  });
});
