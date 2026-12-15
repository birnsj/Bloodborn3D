/**
 * Quake-style Play console (~ / `). Pure DOM so the standalone player can use it.
 * Commands are registered by the host (GameRuntime); unknown lines echo an error.
 */

const PANEL_STYLE = [
  'position:absolute',
  'left:0',
  'right:0',
  'bottom:0',
  'z-index:50',
  'display:none',
  'flex-direction:column',
  'gap:4px',
  'padding:8px 10px 10px',
  'background:rgba(0,0,0,0.78)',
  'border-top:1px solid rgba(255,255,255,0.18)',
  'font:13px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  'color:#e8f0ff',
  'box-sizing:border-box',
].join(';');

const LOG_STYLE = [
  'max-height:7.5em',
  'overflow:auto',
  'white-space:pre-wrap',
  'word-break:break-word',
  'opacity:0.9',
].join(';');

const ROW_STYLE = [
  'display:flex',
  'align-items:center',
  'gap:6px',
].join(';');

const INPUT_STYLE = [
  'flex:1',
  'min-width:0',
  'background:transparent',
  'border:0',
  'outline:none',
  'color:inherit',
  'font:inherit',
  'padding:2px 0',
].join(';');

function noopConsole() {
  return {
    el: null,
    isOpen() { return false; },
    open() {},
    close() {},
    toggle() {},
    setCommandHandler() {},
    dispose() {},
  };
}

/**
 * @param {{
 *   parent?: HTMLElement|null,
 *   canvas?: HTMLCanvasElement|null,
 *   onOpenChange?: (open: boolean) => void,
 * }} [options]
 */
export function createPlayConsole({
  parent = null,
  canvas = null,
  onOpenChange = null,
} = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return noopConsole();
  }

  const host = parent
    || canvas?.parentElement
    || document.body
    || null;

  const el = document.createElement('div');
  el.className = 'bb-play-console';
  el.dataset.testid = 'play-console';
  el.style.cssText = PANEL_STYLE;

  const log = document.createElement('div');
  log.className = 'bb-play-console__log';
  log.style.cssText = LOG_STYLE;
  log.setAttribute('aria-live', 'polite');

  const row = document.createElement('div');
  row.style.cssText = ROW_STYLE;

  const prompt = document.createElement('span');
  prompt.textContent = '>';
  prompt.setAttribute('aria-hidden', 'true');

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'bb-play-console__input';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Play console');
  input.style.cssText = INPUT_STYLE;

  row.append(prompt, input);
  el.append(log, row);
  if (host) {
    const computed = typeof getComputedStyle === 'function' ? getComputedStyle(host) : null;
    if (computed && computed.position === 'static') {
      host.style.position = 'relative';
    }
    host.appendChild(el);
  }

  let open = false;
  /** @type {((line: string) => string|void)|null} */
  let commandHandler = null;
  const history = [];
  let historyIndex = -1;

  const notify = () => {
    if (typeof onOpenChange === 'function') onOpenChange(open);
  };

  const appendLog = (text) => {
    const line = String(text ?? '');
    if (!line) return;
    if (log.textContent) log.textContent += `\n${line}`;
    else log.textContent = line;
    log.scrollTop = log.scrollHeight;
  };

  const setOpen = (next) => {
    open = Boolean(next);
    el.style.display = open ? 'flex' : 'none';
    if (open) {
      input.value = '';
      historyIndex = history.length;
      // Next frame so the toggle key does not land in the field.
      requestAnimationFrame(() => {
        if (open) input.focus();
      });
    } else if (document.activeElement === input) {
      input.blur();
    }
    notify();
  };

  const runLine = (raw) => {
    const line = String(raw ?? '').trim();
    if (!line) return;
    history.push(line);
    if (history.length > 40) history.shift();
    historyIndex = history.length;
    appendLog(`> ${line}`);
    let reply = '';
    try {
      reply = commandHandler ? (commandHandler(line) ?? '') : 'no commands';
    } catch (err) {
      reply = err?.message || String(err);
    }
    if (reply) appendLog(String(reply));
    input.value = '';
  };

  const onInputKeyDown = (e) => {
    // Keep Play WASD / Esc-stop from seeing console keystrokes.
    e.stopPropagation();
    if (e.code === 'Enter') {
      e.preventDefault();
      runLine(input.value);
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.code === 'Backquote') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.code === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      historyIndex = Math.max(0, historyIndex - 1);
      input.value = history[historyIndex] || '';
      input.setSelectionRange(input.value.length, input.value.length);
      return;
    }
    if (e.code === 'ArrowDown') {
      e.preventDefault();
      if (!history.length) return;
      historyIndex = Math.min(history.length, historyIndex + 1);
      input.value = historyIndex >= history.length ? '' : (history[historyIndex] || '');
      input.setSelectionRange(input.value.length, input.value.length);
    }
  };

  input.addEventListener('keydown', onInputKeyDown);

  return {
    el,
    isOpen() {
      return open;
    },
    open() {
      setOpen(true);
    },
    close() {
      setOpen(false);
    },
    toggle() {
      setOpen(!open);
    },
    setCommandHandler(fn) {
      commandHandler = typeof fn === 'function' ? fn : null;
    },
    /** @internal test helper */
    _runLine(line) {
      runLine(line);
    },
    /** @internal test helper */
    _logText() {
      return log.textContent || '';
    },
    dispose() {
      input.removeEventListener('keydown', onInputKeyDown);
      el.remove();
      commandHandler = null;
      open = false;
    },
  };
}

/**
 * Normalize a console command line to a verb (+ optional args).
 * @param {string} line
 * @returns {{ verb: string, args: string[] }}
 */
export function parsePlayConsoleLine(line) {
  const parts = String(line ?? '').trim().split(/\s+/).filter(Boolean);
  const verb = (parts[0] || '').toLowerCase();
  return { verb, args: parts.slice(1) };
}
