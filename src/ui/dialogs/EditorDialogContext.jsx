import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { normalizeIconColor } from '../../core/iconColor.js';
import {
  DEFAULT_COLOR_PRESETS,
  getMostUsedColors,
  recordColorUse,
} from '../colorHistory.js';
import { useDraggableDialog } from './useDraggableDialog.js';
import { WindowCloseButton } from '../WindowCloseButton.jsx';
import { NewMapSetupFields } from './NewMapSetupFields.jsx';
import { DEFAULT_NEW_MAP_SETUP } from './newMapSetupDefaults.js';
import { CreateProjectSetupFields } from './CreateProjectSetupFields.jsx';
import { DEFAULT_CREATE_PROJECT_SETUP } from './createProjectSetupDefaults.js';
import { OpenLevelPickerFields } from './OpenLevelPickerFields.jsx';
import { toneForMessage } from './dialogMessageTone.js';
import {
  fetchDefaultProjectParentDir,
  pickProjectParentFolder,
} from '../../io/projectsClient.js';

const EditorDialogContext = createContext(null);

/**
 * In-app alert / confirm / prompt / color-picker dialogs.
 * Requests queue so overlapping messages still show in order.
 */
export function EditorDialogProvider({ children }) {
  const [active, setActive] = useState(null);
  const [colorDraft, setColorDraft] = useState('#8490a4');
  const [colorHexText, setColorHexText] = useState('#8490a4');
  const [mostUsed, setMostUsed] = useState(() => getMostUsedColors());
  const [newMapDraft, setNewMapDraft] = useState(() => ({ ...DEFAULT_NEW_MAP_SETUP }));
  const newMapDraftRef = useRef({ ...DEFAULT_NEW_MAP_SETUP });
  const [createProjectDraft, setCreateProjectDraft] = useState(() => ({
    ...DEFAULT_CREATE_PROJECT_SETUP,
  }));
  const createProjectDraftRef = useRef({ ...DEFAULT_CREATE_PROJECT_SETUP });
  const [createProjectBrowsing, setCreateProjectBrowsing] = useState(false);
  const [openLevelDraft, setOpenLevelDraft] = useState({ levels: [], selected: '', currentLevel: '' });
  const openLevelDraftRef = useRef({ levels: [], selected: '', currentLevel: '' });
  const queueRef = useRef([]);
  const inputRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = active;

  const writeNewMapDraft = useCallback((next) => {
    newMapDraftRef.current = next;
    setNewMapDraft(next);
  }, []);

  const writeCreateProjectDraft = useCallback((next) => {
    createProjectDraftRef.current = next;
    setCreateProjectDraft(next);
  }, []);

  const writeOpenLevelDraft = useCallback((next) => {
    openLevelDraftRef.current = next;
    setOpenLevelDraft(next);
  }, []);

  const applySetupDraft = useCallback((spec) => {
    if (!spec) return;
    if (spec.kind === 'newMap') {
      writeNewMapDraft({
        fileName: String(spec.initialFileName || DEFAULT_NEW_MAP_SETUP.fileName),
        mapMode: spec.initialMapMode === 'subtractive' ? 'subtractive' : 'additive',
        seedSky: spec.initialSeedSky !== false,
      });
      return;
    }
    if (spec.kind === 'createProject') {
      writeCreateProjectDraft({
        name: String(spec.initialName || DEFAULT_CREATE_PROJECT_SETUP.name),
        parentDir: String(spec.initialParentDir || DEFAULT_CREATE_PROJECT_SETUP.parentDir),
      });
      setCreateProjectBrowsing(false);
      if (spec.autoBrowseParent !== false) {
        // Defer so we are not setState-ing from inside the dialog queue updater.
        window.setTimeout(() => {
          void (async () => {
            setCreateProjectBrowsing(true);
            try {
              const cur = createProjectDraftRef.current;
              let start = cur.parentDir || '';
              if (!start) {
                try {
                  start = await fetchDefaultProjectParentDir();
                } catch {
                  start = '';
                }
              }
              const data = await pickProjectParentFolder(start);
              if (data?.cancelled || !data?.path) {
                if (!cur.parentDir && start) {
                  writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: start });
                }
                return;
              }
              writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: String(data.path) });
            } catch {
              /* picker unavailable */
            } finally {
              setCreateProjectBrowsing(false);
            }
          })();
        }, 0);
      } else if (!spec.initialParentDir) {
        void fetchDefaultProjectParentDir()
          .then((path) => {
            if (!path) return;
            const cur = createProjectDraftRef.current;
            if (cur.parentDir) return;
            writeCreateProjectDraft({ ...cur, parentDir: path });
          })
          .catch(() => {});
      }
      return;
    }
    if (spec.kind === 'openLevel') {
      const levels = Array.isArray(spec.levels) ? spec.levels.map(String) : [];
      const currentLevel = String(spec.currentLevel || '');
      const selected = levels.includes(currentLevel) ? currentLevel : (levels[0] || '');
      writeOpenLevelDraft({ levels, selected, currentLevel });
    }
  }, [writeCreateProjectDraft, writeNewMapDraft, writeOpenLevelDraft]);

  const dismiss = useCallback((result) => {
    setActive((current) => {
      if (!current) return null;
      current.resolve(result);
      const next = queueRef.current.shift() || null;
      if (next) applySetupDraft(next);
      return next;
    });
  }, [applySetupDraft]);

  const enqueue = useCallback((spec) => new Promise((resolve) => {
    const item = { ...spec, resolve };
    setActive((current) => {
      if (current) {
        queueRef.current.push(item);
        return current;
      }
      applySetupDraft(item);
      return item;
    });
  }), [applySetupDraft]);

  useEffect(() => {
    if (!active || (
      active.kind !== 'prompt'
      && active.kind !== 'newMap'
      && active.kind !== 'createProject'
    )) return undefined;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(id);
  }, [active]);

  // openLevel uses list buttons, not the shared text input.

  useEffect(() => {
    if (!active || active.kind !== 'color') return;
    const initial = normalizeIconColor(active.initialValue) || '#8490a4';
    setColorDraft(initial);
    setColorHexText(initial);
    setMostUsed(getMostUsedColors());
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      const current = activeRef.current;
      if (!current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss(
          current.kind === 'confirm'
            || current.kind === 'prompt'
            || current.kind === 'color'
            || current.kind === 'newMap'
            || current.kind === 'createProject'
            || current.kind === 'openLevel'
            ? null
            : undefined,
        );
      } else if (e.key === 'Enter' && current.kind === 'openLevel') {
        e.preventDefault();
        const name = String(openLevelDraftRef.current.selected || '').trim();
        if (name) dismiss(name);
      } else if (
        e.key === 'Enter'
        && current.kind !== 'prompt'
        && current.kind !== 'color'
        && current.kind !== 'newMap'
        && current.kind !== 'createProject'
        && current.kind !== 'openLevel'
      ) {
        e.preventDefault();
        if (current.kind === 'confirm') dismiss(true);
        else dismiss(undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, dismiss]);

  const alert = useCallback((message, options = {}) => enqueue({
    kind: 'alert',
    title: options.title || titleForMessage(message, 'Notice'),
    message: String(message ?? ''),
    confirmLabel: options.confirmLabel || 'OK',
    tone: options.tone || toneForMessage(message),
    wide: Boolean(options.wide),
  }), [enqueue]);

  const confirm = useCallback((message, options = {}) => enqueue({
    kind: 'confirm',
    title: options.title || 'Confirm',
    message: String(message ?? ''),
    confirmLabel: options.confirmLabel || 'OK',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
  }).then((v) => v === true), [enqueue]);

  const prompt = useCallback((message, options = {}) => enqueue({
    kind: 'prompt',
    title: options.title || 'Input',
    message: String(message ?? ''),
    initialValue: options.initialValue ?? '',
    confirmLabel: options.confirmLabel || 'OK',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
  }).then((v) => (v == null ? null : String(v))), [enqueue]);

  /**
   * Color picker with most-used history.
   * @returns {Promise<string|null>} `#rrggbb`, `''` when cleared, or null if cancelled.
   */
  const pickColor = useCallback((message, options = {}) => enqueue({
    kind: 'color',
    title: options.title || 'Color',
    message: String(message ?? 'Choose a color'),
    initialValue: options.initialValue ?? '#8490a4',
    allowClear: Boolean(options.allowClear),
    confirmLabel: options.confirmLabel || 'OK',
    cancelLabel: options.cancelLabel || 'Cancel',
    clearLabel: options.clearLabel || 'Clear',
    tone: options.tone || 'default',
  }).then((v) => {
    if (v == null) return null;
    if (v === '') return '';
    const hex = normalizeIconColor(v);
    if (!hex) return null;
    recordColorUse(hex);
    return hex;
  }), [enqueue]);

  /**
   * New Level setup: filename + Additive/Subtractive + Sky yes/no.
   * @returns {Promise<{ fileName: string, mapMode: 'additive'|'subtractive', seedSky: boolean }|null>}
   */
  const newMapSetup = useCallback((options = {}) => enqueue({
    kind: 'newMap',
    title: options.title || 'New Level',
    message: options.message
      || 'Choose level mode and sky setup. Next, Windows Explorer asks where to save the level file.',
    initialFileName: options.initialFileName || DEFAULT_NEW_MAP_SETUP.fileName,
    initialMapMode: options.initialMapMode === 'subtractive' ? 'subtractive' : 'additive',
    initialSeedSky: options.initialSeedSky !== false,
    confirmLabel: options.confirmLabel || 'Next…',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
    wide: true,
  }).then((v) => (v && typeof v === 'object' ? v : null)), [enqueue]);

  /**
   * Create Project: name + parent folder (Browse… opens Windows Explorer).
   * @returns {Promise<{ name: string, parentDir: string }|null>}
   */
  const createProjectSetup = useCallback((options = {}) => enqueue({
    kind: 'createProject',
    title: options.title || 'Create Project',
    message: options.message
      || 'Name the project and choose the parent folder in Windows Explorer (Browse…). A new folder is created there.',
    initialName: options.initialName || '',
    initialParentDir: options.initialParentDir || '',
    confirmLabel: options.confirmLabel || 'Create',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
    wide: true,
    autoBrowseParent: options.autoBrowseParent !== false,
  }).then((v) => (v && typeof v === 'object' ? v : null)), [enqueue]);

  /**
   * Open Level: pick from a scrollable list.
   * @returns {Promise<string|null>} level file name
   */
  const openLevelPicker = useCallback((options = {}) => enqueue({
    kind: 'openLevel',
    title: options.title || 'Open Level',
    message: options.message || 'Choose a level to load.',
    levels: Array.isArray(options.levels) ? options.levels : [],
    currentLevel: options.currentLevel || '',
    confirmLabel: options.confirmLabel || 'Open',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
    wide: true,
  }).then((v) => (typeof v === 'string' && v ? v : null)), [enqueue]);

  // Must stay referentially stable while dialogs open and close: consumers list
  // it (or callbacks built on it) as effect dependencies, and a changing value
  // re-ran the editor's level-load effect, replacing the authored world.
  const value = useMemo(() => ({
    alert,
    confirm,
    prompt,
    pickColor,
    newMapSetup,
    createProjectSetup,
    openLevelPicker,
  }), [alert, confirm, prompt, pickColor, newMapSetup, createProjectSetup, openLevelPicker]);

  const confirmNewMap = () => {
    const draft = newMapDraftRef.current;
    const fileName = String(draft.fileName || '').trim();
    if (!fileName) {
      inputRef.current?.focus();
      return;
    }
    dismiss({
      fileName,
      mapMode: draft.mapMode === 'subtractive' ? 'subtractive' : 'additive',
      seedSky: draft.seedSky !== false,
    });
  };

  const confirmCreateProject = () => {
    const draft = createProjectDraftRef.current;
    const name = String(draft.name || '').trim();
    const parentDir = String(draft.parentDir || '').trim();
    if (!name) {
      inputRef.current?.focus();
      return;
    }
    if (!parentDir) return;
    dismiss({ name, parentDir });
  };

  const confirmOpenLevel = () => {
    const name = String(openLevelDraftRef.current.selected || '').trim();
    if (!name) return;
    dismiss(name);
  };

  const browseCreateProjectParent = async () => {
    if (createProjectBrowsing) return;
    setCreateProjectBrowsing(true);
    try {
      const cur = createProjectDraftRef.current;
      let start = cur.parentDir || '';
      if (!start) {
        try {
          start = await fetchDefaultProjectParentDir();
        } catch {
          start = '';
        }
      }
      const data = await pickProjectParentFolder(start);
      if (data?.cancelled || !data?.path) {
        if (!cur.parentDir && start) {
          writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: start });
        }
        return;
      }
      writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: String(data.path) });
    } catch {
      /* picker unavailable — leave typed path */
    } finally {
      setCreateProjectBrowsing(false);
    }
  };

  const applyColorDraft = (raw) => {
    const hex = normalizeIconColor(raw);
    if (!hex) return;
    setColorDraft(hex);
    setColorHexText(hex);
  };

  const confirmColor = () => {
    const fromText = normalizeIconColor(colorHexText);
    const hex = fromText || normalizeIconColor(colorDraft);
    if (!hex) return;
    dismiss(hex);
  };

  const { dialogRef, headerDragProps } = useDraggableDialog(Boolean(active));

  const dialogTree = active ? (
    <div className="bb-dialog-root" role="presentation">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Dismiss dialog"
        onClick={() => dismiss(active.kind === 'alert' ? undefined : null)}
      />
      <div
        ref={dialogRef}
        className={`bb-dialog bb-dialog--${active.tone || 'default'}${active.wide ? ' bb-dialog--wide' : ''}${active.kind === 'color' ? ' bb-dialog--color' : ''}${active.kind === 'newMap' || active.kind === 'createProject' || active.kind === 'openLevel' ? ' bb-dialog--new-map' : ''}${active.kind === 'openLevel' ? ' bb-dialog--open-level' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bb-dialog-title"
        aria-describedby="bb-dialog-body"
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <h2 id="bb-dialog-title" className="bb-dialog__title">{active.title}</h2>
          <WindowCloseButton
            onClick={() => dismiss(
              active.kind === 'confirm'
                || active.kind === 'prompt'
                || active.kind === 'color'
                || active.kind === 'newMap'
                || active.kind === 'createProject'
                || active.kind === 'openLevel'
                ? null
                : undefined,
            )}
          />
        </div>
        <div id="bb-dialog-body" className="bb-dialog__body">
          {active.kind !== 'newMap' && active.kind !== 'createProject' && active.kind !== 'openLevel' && (
            <p className="bb-dialog__message">{active.message}</p>
          )}
          {active.kind === 'newMap' && (
            <>
              <p className="bb-dialog__message">{active.message}</p>
              <NewMapSetupFields
                value={newMapDraft}
                onChange={writeNewMapDraft}
                fileNameRef={inputRef}
                onSubmit={confirmNewMap}
              />
            </>
          )}
          {active.kind === 'createProject' && (
            <>
              <p className="bb-dialog__message">{active.message}</p>
              <CreateProjectSetupFields
                value={createProjectDraft}
                onChange={writeCreateProjectDraft}
                nameRef={inputRef}
                onSubmit={confirmCreateProject}
                onBrowse={browseCreateProjectParent}
                browsing={createProjectBrowsing}
              />
            </>
          )}
          {active.kind === 'openLevel' && (
            <>
              <p className="bb-dialog__message">{active.message}</p>
              <OpenLevelPickerFields
                levels={openLevelDraft.levels}
                currentLevel={openLevelDraft.currentLevel}
                selected={openLevelDraft.selected}
                onSelect={(name) => writeOpenLevelDraft({ ...openLevelDraftRef.current, selected: name })}
                onSubmit={confirmOpenLevel}
              />
            </>
          )}
          {active.kind === 'prompt' && (
            <input
              ref={inputRef}
              className="bb-input bb-dialog__input"
              type="text"
              defaultValue={active.initialValue}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  dismiss(e.currentTarget.value);
                }
              }}
            />
          )}
          {active.kind === 'color' && (
            <div className="bb-color-picker">
              <div className="bb-color-picker__row">
                <input
                  className="bb-color-picker__native"
                  type="color"
                  value={colorDraft}
                  aria-label="Color"
                  onChange={(e) => applyColorDraft(e.target.value)}
                />
                <input
                  className="bb-input bb-color-picker__hex"
                  type="text"
                  spellCheck={false}
                  value={colorHexText}
                  aria-label="Hex color"
                  onChange={(e) => {
                    const raw = e.target.value;
                    setColorHexText(raw);
                    const hex = normalizeIconColor(raw);
                    if (hex) setColorDraft(hex);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      confirmColor();
                    }
                  }}
                />
                <span
                  className="bb-color-picker__preview"
                  style={{ background: normalizeIconColor(colorHexText) || colorDraft }}
                  title={normalizeIconColor(colorHexText) || colorDraft}
                />
              </div>
              {mostUsed.length > 0 && (
                <div className="bb-color-picker__section">
                  <div className="bb-color-picker__label">Most used</div>
                  <div className="bb-color-picker__swatches">
                    {mostUsed.map((swatch) => (
                      <button
                        key={`used-${swatch}`}
                        type="button"
                        className={`bb-color-picker__swatch${swatch === colorDraft ? ' is-active' : ''}`}
                        style={{ background: swatch }}
                        title={swatch}
                        aria-label={swatch}
                        onClick={() => applyColorDraft(swatch)}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div className="bb-color-picker__section">
                <div className="bb-color-picker__label">
                  {mostUsed.length ? 'Presets' : 'Colors'}
                </div>
                <div className="bb-color-picker__swatches">
                  {DEFAULT_COLOR_PRESETS.map((swatch) => (
                    <button
                      key={`preset-${swatch}`}
                      type="button"
                      className={`bb-color-picker__swatch${swatch === colorDraft ? ' is-active' : ''}`}
                      style={{ background: swatch }}
                      title={swatch}
                      aria-label={swatch}
                      onClick={() => applyColorDraft(swatch)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="bb-dialog__footer">
          {(
            active.kind === 'confirm'
            || active.kind === 'prompt'
            || active.kind === 'color'
            || active.kind === 'newMap'
            || active.kind === 'createProject'
            || active.kind === 'openLevel'
          ) && (
            <button
              type="button"
              className="bb-btn"
              onClick={() => dismiss(null)}
            >
              {active.cancelLabel || 'Cancel'}
            </button>
          )}
          {active.kind === 'color' && active.allowClear && (
            <button
              type="button"
              className="bb-btn"
              onClick={() => dismiss('')}
            >
              {active.clearLabel || 'Clear'}
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--active"
            autoFocus={active.kind !== 'prompt' && active.kind !== 'color' && active.kind !== 'newMap' && active.kind !== 'createProject' && active.kind !== 'openLevel'}
            disabled={active.kind === 'openLevel' && !openLevelDraft.selected}
            onClick={() => {
              if (active.kind === 'prompt') {
                dismiss(inputRef.current?.value ?? '');
              } else if (active.kind === 'color') {
                confirmColor();
              } else if (active.kind === 'confirm') {
                dismiss(true);
              } else if (active.kind === 'newMap') {
                confirmNewMap();
              } else if (active.kind === 'createProject') {
                confirmCreateProject();
              } else if (active.kind === 'openLevel') {
                confirmOpenLevel();
              } else {
                dismiss(undefined);
              }
            }}
          >
            {active.confirmLabel || 'OK'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <EditorDialogContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' && dialogTree
        ? createPortal(dialogTree, document.body)
        : null}
    </EditorDialogContext.Provider>
  );
}

export function useEditorDialogs() {
  const ctx = useContext(EditorDialogContext);
  if (!ctx) {
    throw new Error('useEditorDialogs must be used within EditorDialogProvider');
  }
  return ctx;
}

/** Optional access when a provider may be absent (tests). */
export function useEditorDialogsOptional() {
  return useContext(EditorDialogContext);
}

function titleForMessage(message, fallback) {
  const tone = toneForMessage(message);
  if (tone === 'danger') return 'Error';
  if (tone === 'warning') return 'Notice';
  return fallback;
}
