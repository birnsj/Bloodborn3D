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
import { FsBrowserProvider } from './FsBrowserContext.jsx';
import { toneForMessage } from './dialogMessageTone.js';
import {
  fetchDefaultProjectParentDir,
  pickProjectParentFolder,
} from '../../io/projectsClient.js';
import { isFsBrowserPickOpen } from '../../io/fsBrowserPick.js';

const EditorDialogContext = createContext(null);

/**
 * In-app alert / confirm / prompt / color-picker dialogs.
 * Requests queue so overlapping messages still show in order.
 */
export function EditorDialogProvider({ children }) {
  return (
    <FsBrowserProvider>
      <EditorDialogProviderInner>{children}</EditorDialogProviderInner>
    </FsBrowserProvider>
  );
}

function EditorDialogProviderInner({ children }) {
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
  const createProjectBrowseLockRef = useRef(false);
  const createProjectBrowseGenRef = useRef(0);
  const browseCreateProjectParentRef = useRef(async () => {});
  const queueRef = useRef([]);
  const inputRef = useRef(null);
  const defaultButtonRef = useRef(null);
  const cancelButtonRef = useRef(null);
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
      if (spec.autoBrowseParent === false && !spec.initialParentDir) {
        void fetchDefaultProjectParentDir()
          .then((path) => {
            if (!path) return;
            const cur = createProjectDraftRef.current;
            if (cur.parentDir) return;
            writeCreateProjectDraft({ ...cur, parentDir: path });
          })
          .catch(() => {});
      }
    }
  }, [writeCreateProjectDraft, writeNewMapDraft]);

  const applyOpenedDialog = useCallback((spec) => {
    applySetupDraft(spec);
    if (spec?.kind === 'createProject' && spec.autoBrowseParent !== false) {
      window.setTimeout(() => {
        void browseCreateProjectParentRef.current();
      }, 0);
    }
  }, [applySetupDraft]);

  const dismiss = useCallback((result) => {
    let closedCreateProject = false;
    let nextOpened = null;
    setActive((current) => {
      if (!current) return null;
      closedCreateProject = current.kind === 'createProject';
      current.resolve(result);
      nextOpened = queueRef.current.shift() || null;
      return nextOpened;
    });
    // Apply the next dialog outside the updater: StrictMode double-invokes updaters.
    if (closedCreateProject) {
      createProjectBrowseGenRef.current += 1;
      createProjectBrowseLockRef.current = false;
      setCreateProjectBrowsing(false);
    }
    if (nextOpened) applyOpenedDialog(nextOpened);
  }, [applyOpenedDialog]);

  const enqueue = useCallback((spec) => new Promise((resolve) => {
    const item = { ...spec, resolve };
    let opened = null;
    setActive((current) => {
      if (current) {
        queueRef.current.push(item);
        return current;
      }
      opened = item;
      return item;
    });
    // Apply setup outside the updater so StrictMode cannot open two folder pickers.
    if (opened) applyOpenedDialog(opened);
  }), [applyOpenedDialog]);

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

  // Every dialog (queued ones reuse the same buttons) starts on its default button. Without a
  // Save choice the primary button discards, so Cancel is the default there.
  useEffect(() => {
    if (!active || ['prompt', 'color', 'newMap', 'createProject'].includes(active.kind)) return;
    const noSave = active.kind === 'unsavedClose' && active.canSave === false;
    (noSave ? cancelButtonRef : defaultButtonRef).current?.focus();
  }, [active]);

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
      if (isFsBrowserPickOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss(
          current.kind === 'confirm'
            || current.kind === 'unsavedClose'
            || current.kind === 'prompt'
            || current.kind === 'color'
            || current.kind === 'newMap'
            || current.kind === 'createProject'
            ? null
            : undefined,
        );
      } else if (
        e.key === 'Enter'
        && current.kind !== 'prompt'
        && current.kind !== 'color'
        && current.kind !== 'newMap'
        && current.kind !== 'createProject'
      ) {
        // A focused dialog button (Cancel, Don't Save) acts on Enter itself.
        if (e.target?.closest?.('.bb-dialog-root button')) return;
        e.preventDefault();
        if (current.kind === 'confirm') dismiss(true);
        else if (current.kind === 'unsavedClose') dismiss(current.canSave === false ? null : 'save');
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

  /** Save / Don't Save / Cancel before an asset editor closes. */
  const unsavedClose = useCallback((message, options = {}) => enqueue({
    kind: 'unsavedClose',
    title: options.title || 'Unsaved changes',
    message: String(message ?? ''),
    confirmLabel: options.confirmLabel || 'Save',
    discardLabel: options.discardLabel || "Don't Save",
    cancelLabel: options.cancelLabel || 'Cancel',
    canSave: options.canSave !== false,
    tone: options.tone || 'warning',
  }).then((v) => (v === 'save' || v === 'discard' ? v : 'cancel')), [enqueue]);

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
      || 'Choose level mode and sky setup. Next, the file browser asks where to save the level file.',
    initialFileName: options.initialFileName || DEFAULT_NEW_MAP_SETUP.fileName,
    initialMapMode: options.initialMapMode === 'subtractive' ? 'subtractive' : 'additive',
    initialSeedSky: options.initialSeedSky !== false,
    confirmLabel: options.confirmLabel || 'Next…',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
    wide: true,
  }).then((v) => (v && typeof v === 'object' ? v : null)), [enqueue]);

  /**
   * Create Project: name + parent folder (Browse… opens the file browser).
   * @returns {Promise<{ name: string, parentDir: string }|null>}
   */
  const createProjectSetup = useCallback((options = {}) => enqueue({
    kind: 'createProject',
    title: options.title || 'Create Project',
    message: options.message
      || 'Name the project and choose the parent folder (Browse…). A new folder is created there.',
    initialName: options.initialName || '',
    initialParentDir: options.initialParentDir || '',
    confirmLabel: options.confirmLabel || 'Create',
    cancelLabel: options.cancelLabel || 'Cancel',
    tone: options.tone || 'default',
    wide: true,
    autoBrowseParent: options.autoBrowseParent !== false,
  }).then((v) => (v && typeof v === 'object' ? v : null)), [enqueue]);

  // Must stay referentially stable while dialogs open and close: consumers list
  // it (or callbacks built on it) as effect dependencies, and a changing value
  // re-ran the editor's level-load effect, replacing the authored world.
  const value = useMemo(() => ({
    alert,
    confirm,
    unsavedClose,
    prompt,
    pickColor,
    newMapSetup,
    createProjectSetup,
  }), [alert, confirm, unsavedClose, prompt, pickColor, newMapSetup, createProjectSetup]);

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

  const browseCreateProjectParent = useCallback(async () => {
    if (createProjectBrowseLockRef.current) return;
    createProjectBrowseLockRef.current = true;
    const gen = createProjectBrowseGenRef.current;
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
      if (gen !== createProjectBrowseGenRef.current) return;
      const data = await pickProjectParentFolder(start);
      if (gen !== createProjectBrowseGenRef.current) return;
      if (data?.cancelled || !data?.path) {
        if (!createProjectDraftRef.current.parentDir && start) {
          writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: start });
        }
        return;
      }
      writeCreateProjectDraft({ ...createProjectDraftRef.current, parentDir: String(data.path) });
    } catch {
      /* picker unavailable — leave typed path */
    } finally {
      if (gen === createProjectBrowseGenRef.current) {
        createProjectBrowseLockRef.current = false;
        setCreateProjectBrowsing(false);
      }
    }
  }, [writeCreateProjectDraft]);
  useEffect(() => {
    browseCreateProjectParentRef.current = browseCreateProjectParent;
  }, [browseCreateProjectParent]);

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
        className={`bb-dialog bb-dialog--${active.tone || 'default'}${active.wide ? ' bb-dialog--wide' : ''}${active.kind === 'color' ? ' bb-dialog--color' : ''}${active.kind === 'newMap' || active.kind === 'createProject' ? ' bb-dialog--new-map' : ''}`}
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
                || active.kind === 'unsavedClose'
                || active.kind === 'prompt'
                || active.kind === 'color'
                || active.kind === 'newMap'
                || active.kind === 'createProject'
                ? null
                : undefined,
            )}
          />
        </div>
        <div id="bb-dialog-body" className="bb-dialog__body">
          {active.kind !== 'newMap' && active.kind !== 'createProject' && (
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
            || active.kind === 'unsavedClose'
            || active.kind === 'prompt'
            || active.kind === 'color'
            || active.kind === 'newMap'
            || active.kind === 'createProject'
          ) && (
            <button
              ref={cancelButtonRef}
              type="button"
              className="bb-btn"
              onClick={() => dismiss(null)}
            >
              {active.cancelLabel || 'Cancel'}
            </button>
          )}
          {active.kind === 'unsavedClose' && active.canSave !== false && (
            <button
              type="button"
              className="bb-btn"
              onClick={() => dismiss('discard')}
            >
              {active.discardLabel || "Don't Save"}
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
            className={`bb-btn${active.tone === 'danger' ? ' bb-btn--record' : ' bb-btn--primary'}`}
            ref={defaultButtonRef}
            onClick={() => {
              if (active.kind === 'prompt') {
                dismiss(inputRef.current?.value ?? '');
              } else if (active.kind === 'color') {
                confirmColor();
              } else if (active.kind === 'confirm') {
                dismiss(true);
              } else if (active.kind === 'unsavedClose') {
                dismiss(active.canSave === false ? 'discard' : 'save');
              } else if (active.kind === 'newMap') {
                confirmNewMap();
              } else if (active.kind === 'createProject') {
                confirmCreateProject();
              } else {
                dismiss(undefined);
              }
            }}
          >
            {active.kind === 'unsavedClose' && active.canSave === false
              ? (active.discardLabel || "Don't Save")
              : (active.confirmLabel || 'OK')}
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

function titleForMessage(message, fallback) {
  const tone = toneForMessage(message);
  if (tone === 'danger') return 'Error';
  if (tone === 'warning') return 'Notice';
  return fallback;
}
