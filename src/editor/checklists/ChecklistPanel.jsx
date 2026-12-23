import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import {
  CHECKLISTS_CHANGED_EVENT,
  fetchChecklistsDoc,
  flushChecklistsToDisk,
  persistChecklistsDoc,
} from './checklistsApi.js';
import {
  checklistsSize,
  checklistsVisible,
  createChecklistItem,
  patchChecklistItem,
  projectItems,
  removeChecklistItem,
  setChecklistsSize,
  setChecklistsVisible,
  setProjectItems,
} from './checklistsModel.js';
import {
  fetchLevelChecklist,
  flushLevelChecklists,
  setLevelChecklist,
} from './levelChecklistApi.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { PanelSearch } from '../../ui/PanelSearch.jsx';

/** Stable empty list so memoized callbacks do not change identity every render. */
const NO_ITEMS = [];

function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  const scaleRaw = app
    ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
    : 1;
  return Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
}

/**
 * Editor-only floating checklist (project + per-level).
 * Project → `.editor-local/project-checklist.json` (this workspace, git-tracked).
 * Level → `Levels/<name>.checklist`, next to the level JSON. Not level data: no dirty state.
 * Prefs → `.editor-local/checklists.json`. Hidden in Play.
 */
export function ChecklistPanel() {
  const { mode, levelName } = useEditor();
  const [doc, setDoc] = useState(() => setProjectItems({}, []));
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('project');
  const [query, setQuery] = useState('');
  // The task being typed stays listed even once its text stops matching the search.
  const [editingId, setEditingId] = useState(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const panelRef = useRef(null);
  const getHostEl = useCallback(
    () => panelRef.current?.closest?.('.bb-dock-host')
      || panelRef.current?.closest?.('.bb-app')
      || document.querySelector('.bb-dock-host'),
    [],
  );
  const [pos, setPos] = useState({ x: null, y: 56 });

  const levelKey = levelName || 'untitled.json';
  // Level tasks for the open level. Edits wait until its sidecar has loaded (see levelChecklistApi.js).
  const [levelList, setLevelList] = useState({ key: null, items: [], error: false });
  const levelReady = levelList.key === levelKey && !levelList.error;
  const levelFailed = levelList.key === levelKey && levelList.error;
  const levelItems = levelReady ? levelList.items : NO_ITEMS;
  useEffect(() => {
    let cancelled = false;
    fetchLevelChecklist(levelKey).then(
      (items) => {
        if (!cancelled) setLevelList({ key: levelKey, items, error: false });
      },
      () => {
        if (!cancelled) setLevelList({ key: levelKey, items: [], error: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [levelKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await fetchChecklistsDoc();
      if (cancelled) return;
      setDoc(loaded);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const commitDoc = useCallback((mutator) => {
    setDoc((prev) => {
      const next = mutator(prev);
      // Memory + localStorage immediately; disk PUT debounced inside persistChecklistsDoc.
      void persistChecklistsDoc(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const flush = () => {
      void flushChecklistsToDisk();
      void flushLevelChecklists();
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, []);

  useEffect(() => {
    const onChanged = (e) => {
      if (e?.detail) setDoc(e.detail);
    };
    window.addEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
  }, []);

  const visible = checklistsVisible(doc);
  // Level tab is strictly the open level file — never merges other levels or project.
  const items = tab === 'project'
    ? projectItems(doc)
    : levelItems;
  const needle = query.trim().toLowerCase();
  const visibleItems = needle
    ? items.filter((item) => item.id === editingId
      || String(item.text || '').toLowerCase().includes(needle))
    : items;

  const mapItems = useCallback((mapper) => {
    if (tab === 'project') {
      commitDoc((prev) => setProjectItems(prev, mapper(projectItems(prev))));
      return;
    }
    if (!levelReady) return;
    const next = setLevelChecklist(levelKey, mapper(levelItems));
    setLevelList({ key: levelKey, items: next, error: false });
  }, [commitDoc, tab, levelKey, levelReady, levelItems]);

  const addItem = () => {
    setQuery(''); // an empty new task would be filtered out
    mapItems((current) => [...current, createChecklistItem({ text: '' })]);
  };

  const closePanel = () => {
    commitDoc((prev) => setChecklistsVisible(prev, false));
  };
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'checklist',
    trayTitle: 'Checklist',
    onTrayClose: closePanel,
  });

  const onDragHandleDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowMove) return;
    e.preventDefault();
    const panel = e.currentTarget.closest('.bb-checklist-panel');
    const host = e.currentTarget.closest('.bb-dock-host');
    if (!panel || !host) return;
    // .bb-app uses transform: scale(); client coords are scaled, CSS left/top are not.
    const scale = readUiScale(host);
    const hostRect = host.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const grabX = e.clientX - panelRect.left;
    const grabY = e.clientY - panelRect.top;
    const maxX = Math.max(8, host.clientWidth - panel.offsetWidth - 8);
    const maxY = Math.max(8, host.clientHeight - panel.offsetHeight - 8);
    dragRef.current = { grabX, grabY, hostRect, scale, maxX, maxY };

    const localPos = (clientX, clientY) => {
      const d = dragRef.current;
      if (!d) return { x: 8, y: 8 };
      const x = (clientX - d.hostRect.left - d.grabX) / d.scale;
      const y = (clientY - d.hostRect.top - d.grabY) / d.scale;
      return {
        x: Math.max(8, Math.min(d.maxX, x)),
        y: Math.max(8, Math.min(d.maxY, y)),
      };
    };

    // Switch from right-anchored default to left/top immediately so the first
    // move does not jump (and cursor stays under the grab point).
    setPos(localPos(e.clientX, e.clientY));

    const onMove = (ev) => {
      setPos(localPos(ev.clientX, ev.clientY));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeCornerDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowResize) return;
    e.preventDefault();
    e.stopPropagation();
    const size = checklistsSize(doc);
    const uiScale = readUiScale(e.currentTarget);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: size.w,
      startH: size.h,
      uiScale,
    };

    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = (ev.clientX - r.startX) / r.uiScale;
      const dy = (ev.clientY - r.startY) / r.uiScale;
      commitDoc((prev) => setChecklistsSize(prev, {
        w: Math.round(r.startW + dx),
        h: Math.round(r.startH + dy),
      }));
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (mode === 'play' || !ready || !visible) return null;

  const size = checklistsSize(doc);
  const style = chrome.applyFrameStyle({
    ...(pos.x == null
      ? { top: `${pos.y}px`, right: '16px' }
      : { top: `${pos.y}px`, left: `${pos.x}px` }),
    width: `${size.w}px`,
    height: `${size.h}px`,
  });

  const levelLabel = levelKey;
  const doneCount = items.filter((i) => i.done).length;

  return (
    <div className="bb-checklist-layer" aria-label="Checklists">
      <aside
        ref={panelRef}
        className={`bb-checklist-panel${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}`}
        style={style}
        {...tutorialProps('checklists.panel')}
      >
        <header
          className="bb-checklist-panel__bar"
          onPointerDown={onDragHandleDown}
        >
          <span className="bb-checklist-panel__title">Checklist</span>
          <span className="bb-checklist-panel__count">
            {doneCount}/{items.length}
          </span>
          <WindowChromeButtons
            className="bb-checklist-panel__chrome"
            closeTitle="Close checklist"
            {...chrome.chromeProps}
            onClose={closePanel}
          />
        </header>

        <div className="bb-checklist-panel__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'project'}
            className={`bb-checklist-panel__tab${tab === 'project' ? ' is-active' : ''}`}
            onClick={() => setTab('project')}
            {...helpProps('checklists.project')}
          >
            Project
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'level'}
            className={`bb-checklist-panel__tab${tab === 'level' ? ' is-active' : ''}`}
            onClick={() => setTab('level')}
            title={`Level tasks for ${levelLabel}`}
            {...helpProps('checklists.level')}
          >
            Level
          </button>
        </div>

        {tab === 'level' ? (
          <div className="bb-checklist-panel__level-name" title={levelLabel}>
            {levelLabel}
          </div>
        ) : (
          <div className="bb-checklist-panel__level-name" title="Workspace project">
            This project
          </div>
        )}

        <div className="bb-panel-search-bar">
          <PanelSearch
            value={query}
            onChange={setQuery}
            placeholder="Search tasks"
            ariaLabel="Search tasks"
            helpId="checklists.search"
          />
        </div>

        <ul className="bb-checklist-panel__list">
          {items.length === 0 && (
            <li className="bb-checklist-panel__empty">
              {tab === 'project' && 'No project tasks yet.'}
              {tab === 'level' && levelFailed && 'Could not load this level’s tasks. Editing is off until the editor API is back.'}
              {tab === 'level' && !levelReady && !levelFailed && 'Loading…'}
              {tab === 'level' && levelReady && 'No tasks for this level.'}
            </li>
          )}
          {items.length > 0 && visibleItems.length === 0 && (
            <li className="bb-checklist-panel__empty">No matching tasks.</li>
          )}
          {visibleItems.map((item) => (
            <li key={item.id} className={`bb-checklist-panel__item${item.done ? ' is-done' : ''}`}>
              <input
                type="checkbox"
                checked={item.done}
                aria-label="Done"
                onChange={(e) => {
                  const done = e.target.checked;
                  mapItems((current) => patchChecklistItem(current, item.id, { done }));
                }}
              />
              <input
                type="text"
                className="bb-checklist-panel__text"
                value={item.text}
                placeholder="Task…"
                onFocus={() => setEditingId(item.id)}
                onBlur={() => setEditingId(null)}
                onChange={(e) => {
                  const text = e.target.value;
                  mapItems((current) => patchChecklistItem(current, item.id, { text }));
                }}
              />
              <button
                type="button"
                className="bb-checklist-panel__delete"
                title="Remove"
                aria-label="Remove"
                onClick={() => mapItems((current) => removeChecklistItem(current, item.id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>

        <div className="bb-checklist-panel__footer">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={addItem}
            {...helpProps('checklists.add')}
          >
            + Add
          </button>
        </div>

        {chrome.allowResize ? (
          <div
            className="bb-checklist-panel__resize bb-float-resize"
            role="separator"
            aria-orientation="both"
            aria-label="Resize checklist"
            title="Drag to resize"
            onPointerDown={onResizeCornerDown}
            {...helpProps('checklists.scale')}
          />
        ) : null}
      </aside>
    </div>
  );
}
