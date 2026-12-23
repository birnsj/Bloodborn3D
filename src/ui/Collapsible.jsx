import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { IconCollapse, IconExpand } from './icons.jsx';
import { helpProps } from './hoverHelp/helpProps.js';
import { usePanelSearchQuery } from './usePanelSearchFilter.js';

const CollapseGroupContext = createContext(null);
const CollapseGroupActionsContext = createContext(null);
/** Nesting depth under the nearest CollapsibleGroup (0 = root section). */
const CollapseNestingContext = createContext(0);

const STORAGE_PREFIX = 'bloodbound.ui.collapse.';

/** Collapse All / Expand All for the nearest CollapsibleGroup. */
function useCollapseGroupActions() {
  return useContext(CollapseGroupActionsContext);
}

/**
 * Collapse / Expand control for the nearest CollapsibleGroup.
 * One ghost button: Collapse All flips to Expand All after collapsing (editor-wide).
 * `mode` is accepted for call-site compatibility; both values use the flip button.
 */
export function CollapsibleGroupToolbar({
  className = 'bb-collapse-group__actions',
  mode: _mode = 'collapse',
  collapseHelpProps = null,
  expandHelpProps = null,
} = {}) {
  const api = useCollapseGroupActions();
  if (!api) return null;

  const showExpand = Boolean(api.allCollapsed);
  return (
    <div className={className}>
      <button
        type="button"
        className="bb-btn bb-btn--ghost"
        title={showExpand ? 'Expand all sections' : 'Collapse all sections'}
        onClick={showExpand ? api.expandAll : api.collapseAll}
        {...(showExpand
          ? (expandHelpProps || collapseHelpProps || {})
          : (collapseHelpProps || {}))}
      >
        {showExpand ? 'Expand All' : 'Collapse All'}
      </button>
    </div>
  );
}

function storageKeyFor(key) {
  return `${STORAGE_PREFIX}${key}`;
}

function readStoredOpen(storageKey, defaultOpen) {
  if (!storageKey) return defaultOpen;
  try {
    const raw = localStorage.getItem(storageKeyFor(storageKey));
    if (raw == null) return defaultOpen;
    return raw === '1';
  } catch {
    return defaultOpen;
  }
}

function writeStoredOpen(storageKey, open) {
  if (!storageKey) return;
  try {
    localStorage.setItem(storageKeyFor(storageKey), open ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function writeStoredOpenByPrefixes(prefixes, open) {
  if (!prefixes?.length) return;
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
      const suffix = key.slice(STORAGE_PREFIX.length);
      if (prefixes.some((prefix) => suffix === prefix || suffix.startsWith(prefix))) {
        keys.push(key);
      }
    }
    const value = open ? '1' : '0';
    for (const key of keys) localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/**
 * Groups sibling Collapsibles and exposes Collapse all / Expand all.
 * Nested Collapsibles register with the nearest group.
 * Expand All opens only root (depth 0) sections; nested stay collapsed.
 *
 * @param {string[]} [storagePrefixes] optional localStorage key prefixes (e.g. `world.`)
 *   so unmounted nested sections also sync when collapsing/expanding all
 */
export function CollapsibleGroup({
  children,
  showControls = true,
  storagePrefixes = null,
}) {
  const membersRef = useRef(new Map());
  const [epoch, setEpoch] = useState(0);
  const [allCollapsed, setAllCollapsed] = useState(false);

  const register = useCallback((id, api) => {
    membersRef.current.set(id, api);
    return () => {
      membersRef.current.delete(id);
    };
  }, []);

  const collapseAll = useCallback(() => {
    writeStoredOpenByPrefixes(storagePrefixes, false);
    for (const api of membersRef.current.values()) {
      api.setOpen(false);
    }
    setAllCollapsed(true);
    setEpoch((n) => n + 1);
  }, [storagePrefixes]);

  const expandAll = useCallback(() => {
    // Clear storage first so remounted nested sections stay closed.
    writeStoredOpenByPrefixes(storagePrefixes, false);
    for (const api of membersRef.current.values()) {
      api.setOpen(api.depth === 0);
    }
    setAllCollapsed(false);
    setEpoch((n) => n + 1);
  }, [storagePrefixes]);

  const setAll = useCallback((open) => {
    if (open) expandAll();
    else collapseAll();
  }, [collapseAll, expandAll]);

  const actions = { collapseAll, expandAll, setAll, allCollapsed };

  return (
    <CollapseGroupActionsContext.Provider value={actions}>
      <CollapseGroupContext.Provider value={{ register, epoch }}>
        <CollapseNestingContext.Provider value={0}>
          {showControls ? <CollapsibleGroupToolbar /> : null}
          {children}
        </CollapseNestingContext.Provider>
      </CollapseGroupContext.Provider>
    </CollapseGroupActionsContext.Provider>
  );
}

export function Collapsible({
  title,
  defaultOpen = true,
  children,
  storageKey,
  /** Hover-help id for the dropdown header. Defaults to storageKey. */
  helpId = null,
  /** When true/false, overrides the stored open state for display only (e.g. Settings search). */
  forceOpen = null,
}) {
  const id = useId();
  const group = useContext(CollapseGroupContext);
  const depth = useContext(CollapseNestingContext);
  const panelQuery = usePanelSearchQuery();
  const [open, setOpen] = useState(() => readStoredOpen(storageKey, defaultOpen));
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;

  useEffect(() => {
    if (!group) return undefined;
    return group.register(id, {
      depth,
      setOpen: (next) => {
        const value = Boolean(next);
        setOpenRef.current(value);
        writeStoredOpen(storageKey, value);
      },
    });
  }, [group, id, storageKey, depth]);

  // Re-read storage after group Collapse/Expand all (covers remounted nested sections).
  useEffect(() => {
    if (!group || group.epoch === 0) return;
    setOpen(readStoredOpen(storageKey, defaultOpen));
  }, [group, group?.epoch, storageKey, defaultOpen]);

  const toggle = () => {
    // While forced (Settings search), the header can't change what is shown, so don't
    // silently flip the stored state either.
    if (forceOpen != null || panelQuery) return;
    setOpen((v) => {
      const next = !v;
      writeStoredOpen(storageKey, next);
      return next;
    });
  };

  const shown = panelQuery ? true : (forceOpen == null ? open : Boolean(forceOpen));
  const headerHelpId = helpId || storageKey || null;

  return (
    <div className="bb-collapse">
      <button type="button" className="bb-collapse__head" onClick={toggle} {...helpProps(headerHelpId)}>
        <span className="bb-collapse__chevron">
          {shown ? <IconCollapse /> : <IconExpand />}
        </span>
        <span>{title}</span>
      </button>
      {shown ? (
        <CollapseNestingContext.Provider value={depth + 1}>
          <div className="bb-collapse__body">{children}</div>
        </CollapseNestingContext.Provider>
      ) : null}
    </div>
  );
}
