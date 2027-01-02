import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../EditorContext.jsx';
import { EditorSettingsDialog } from '../EditorSettingsDialog.jsx';
import { GameSettingsDialog } from '../GameSettingsDialog.jsx';
import { RenderingSettingsDialog } from '../RenderingSettingsDialog.jsx';
import { launchGameFromEditor } from '../play/launchGameAction.js';
import { PackageGameDialog } from '../packageGame/PackageGameDialog.jsx';
import { confirmReplaceLevel } from '../confirmReplaceLevel.js';
import { isPackageGameRunning, packageGameFromEditor } from '../packageGame/packageGameAction.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { ColorThemeDialog } from './ColorThemeDialog.jsx';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { useOpenPrefabEditor } from '../prefabs/useOpenPrefabEditor.js';
import { useOpenParticleEditor } from '../particles/useOpenParticleEditor.js';
import { useOpenSkyboxEditor } from '../skybox/useOpenSkyboxEditor.js';
import { useOpenLensflareEditor } from '../lensflare/useOpenLensflareEditor.js';
import { useOpenImageEditor } from '../imageEdit/useOpenImageEditor.js';
import { useOpenTextureEditor } from '../assets/useOpenTextureEditor.js';
import { useOpenDockableEditor } from './useOpenDockableEditor.js';
import { useHoverHelp } from '../../ui/hoverHelp/HoverHelpContext.jsx';
import { KeyboardShortcutsDialog } from '../../ui/hoverHelp/KeyboardShortcutsDialog.jsx';
import { EncyclopediaDialog } from '../../ui/hoverHelp/EncyclopediaDialog.jsx';
import { AiUsageDialog } from '../aiAssets/AiUsageDialog.jsx';
import {
  closeEncyclopedia,
  getEncyclopediaUiState,
  openEncyclopedia,
  subscribeEncyclopediaUi,
} from '../../ui/hoverHelp/encyclopediaUiStore.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useTutorials } from '../../tutorials/tutorialContext.js';
import { LAYOUT_MODE_OPTIONS } from '../viewport/viewportPrefs.js';
import { readSharedViewportLayoutMode } from '../viewport/sharedViewportLayout.js';
import {
  ASK_CHATGPT_CHANGED_EVENT,
  getAskFloatVisibleSync,
  toggleAskFloatVisible,
} from '../askChatgpt/askChatgptStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  createEditorProject,
  fetchActiveProject,
  openEditorProject,
  pickOpenProjectFolder,
} from '../../io/projectsClient.js';
import { listLevels, pickOpenLevelFile, pickSaveLevelFile } from '../../io/levelFileApi.js';
import { refreshTree as refreshProjectArtTree } from '../projectArt/projectArtStore.js';
import { bootstrapProjectEditorSession, restoreOrBootstrapProjectSession } from '../projectSessionBootstrap.js';
import { isolateProjectAssetCaches, releaseProjectPreviewBorrowers } from '../assets/isolateProjectAssetCaches.js';
import {
  filterRecentLevels,
  getRecentLevelsSnapshot,
  subscribeRecentLevels,
} from '../recentLevels.js';
import { TOOL_DISPLAY_NAME, TOOL_LOGO_URL } from '../productIdentity.js';
import { cascadeFloatingWindows } from './cascadeFloatingWindows.js';
import { getLiveToolDockApi } from './liveToolDockApi.js';
import { allowProjectSwitch, resetEditorsForNewProject } from '../persistence/projectSwitch.js';
import { isToolDockWorkspace } from './workspaceToolDock.js';
import {
  applyLegacyPlanarConversion,
  describeLegacyPlanarConversion,
  planLegacyPlanarConversion,
  rememberLegacyPlanarMigration,
  worldHasMigratedPlanarReflector,
} from '../legacyPlanarConversion.js';
import { useLegacyPlanarAutoConvert } from '../useLegacyPlanarAutoConvert.js';
import { isModularPieceEditorOpen, setModularPieceEditorOpen } from '../modularPieces/windowStore.js';
import { isLineProducerOpen, setLineProducerOpen } from '../lineProducer/windowStore.js';
import { holdKeysForOpenWindow } from '../ownedMap/ownedMapKeyboardScope.js';
import { placeOpenMenuFlyout } from '../../ui/openMenuScroll.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';

const MenuPopupContext = createContext(null);

function Menu({ label, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const popupRef = useRef(null);
  const listRef = useRef(null);
  useOpenMenuScroll(open, listRef);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (ref.current?.contains(e.target)) return;
      if (e.target?.closest?.('.bb-menu-list--flyout')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className="bb-menu" ref={ref}>
      <button
        type="button"
        className={`bb-menu-trigger${open ? ' is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open && (
        <MenuPopupContext.Provider value={popupRef}>
          <div className="bb-menu-popup" ref={popupRef}>
            <ul className="bb-menu-list" ref={listRef} role="menu">
              {typeof children === 'function' ? children(() => setOpen(false)) : children}
            </ul>
          </div>
        </MenuPopupContext.Provider>
      )}
    </div>
  );
}

function SubMenu({ label, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const flyoutRef = useRef(null);
  const popupRef = useContext(MenuPopupContext);
  useOpenMenuScroll(open, flyoutRef);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (ref.current?.contains(e.target) || flyoutRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => placeOpenMenuFlyout(flyoutRef.current, ref.current, document.body, 'right');
    place();
    const frame = requestAnimationFrame(place);
    const list = popupRef?.current?.querySelector('.bb-menu-list');
    list?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      list?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
  }, [open, popupRef]);

  const flyout = open && typeof document !== 'undefined' ? createPortal(
    <ul
      className="bb-menu-list bb-menu-list--flyout"
      ref={flyoutRef}
      role="menu"
    >
      {typeof children === 'function' ? children(() => setOpen(false)) : children}
    </ul>,
    document.body,
  ) : null;

  return (
    <li className="bb-menu-submenu" ref={ref}>
      <button
        type="button"
        className={`bb-menu-item bb-menu-item--submenu${open ? ' is-open' : ''}`}
        onMouseEnter={() => setOpen(true)}
        // Hover already opened it; a click must not toggle it shut again.
        onClick={() => setOpen(true)}
      >
        <span>{label}</span>
        <span className="bb-menu-shortcut">▸</span>
      </button>
      {flyout}
    </li>
  );
}

function Item({ label, shortcut, disabled, onClick, close, checked, helpId = null, disabledReason = null }) {
  return (
    <li>
      <button
        type="button"
        className="bb-menu-item"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          onClick?.();
          close?.();
        }}
        {...(helpId ? helpProps(helpId, disabled ? (disabledReason || 'Unavailable.') : null) : {})}
      >
        <span>{checked ? `✓ ${label}` : label}</span>
        {shortcut ? <span className="bb-menu-shortcut">{shortcut}</span> : null}
      </button>
    </li>
  );
}

function Sep() {
  return <li className="bb-menu-sep" aria-hidden="true" />;
}

export function AppMenuBar() {
  const {
    mode,
    levelName,
    levels,
    world,
    canUndo,
    canRedo,
    selectedActorIds,
    saveLevel,
    saveLevelAs,
    saveAll,
    createNewMap,
    applyLevelData,
    loadLevel,
    loadLevelUnchecked,
    isDirty,
    confirmDiscardChanges,
    forgetTutorialReturn,
    notify,
    refreshLevels,
    undo,
    redo,
    duplicateSelected,
    deleteSelected,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    gridSnap,
    gridSize,
    play,
    stop,
    runtimeRef,
    placeEnvironment,
    setDirty,
  } = useEditor();
  const { settings: editorSettings } = useEditorSettings();
  const {
    layout,
    patch,
    togglePanel,
    toggleMaximizeViewport,
    resetLayout,
    setWorkspace,
    setUiScale,
    setColorTheme,
    setCustomTheme,
    colorThemes,
    setViewportLayoutMode,
    viewScales,
    namedLayouts,
    activeNamedLayout,
    layoutDirty,
    saveLayout,
    saveLayoutAs,
    loadNamedLayout,
    renameNamedLayout,
    deleteNamedLayout,
    factoryLayoutId,
    dockApiRef,
    toolDockApiRef,
    persistDockLayout,
  } = useLayout();
  const openMaterialEditor = useOpenMaterialEditor();
  const openPrefabEditor = useOpenPrefabEditor();
  const openTextureEditor = useOpenTextureEditor();
  const openParticleEditor = useOpenParticleEditor();
  const openSkyboxEditor = useOpenSkyboxEditor();
  const openLensflareEditor = useOpenLensflareEditor();
  const openImageEditor = useOpenImageEditor();
  const openCharactersEditor = useOpenDockableEditor('characters');
  const openAnimationEditor = useOpenDockableEditor('animation');
  const { showHoverHelp, setShowHoverHelp } = useHoverHelp();
  const {
    openTutorialsPanel,
    startAcademyTour,
    stopAcademyTour,
    tourActive,
  } = useTutorials();
  const { alert, confirm, prompt, unsavedClose, newMapSetup, createProjectSetup } = useEditorDialogs();
  const { refreshRegistry, selectAsset, clearSelection, resetProjectAssetCaches } = useAssetBrowser();
  const [activeProjectName, setActiveProjectName] = useState('BloodBound');
  const recentLevelEntries = useSyncExternalStore(
    subscribeRecentLevels,
    getRecentLevelsSnapshot,
    getRecentLevelsSnapshot,
  );
  // Prefer game maps that still exist; if the editor list is empty/stale, still show MRU game maps.
  const recentLevels = levels?.length
    ? filterRecentLevels(levels, recentLevelEntries)
    : filterRecentLevels(recentLevelEntries, recentLevelEntries);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [aiUsageOpen, setAiUsageOpen] = useState(false);
  const encyclopediaUi = useSyncExternalStore(
    subscribeEncyclopediaUi,
    getEncyclopediaUiState,
    () => ({ open: false, session: 0, termId: null }),
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customThemeOpen, setCustomThemeOpen] = useState(false);
  const [gameSettingsOpen, setGameSettingsOpen] = useState(false);
  const [packageGameUi, setPackageGameUi] = useState(null);
  const [askFloatVisible, setAskFloatVisible] = useState(() => getAskFloatVisibleSync());
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeGameSettings = useCallback(() => setGameSettingsOpen(false), []);
  const [renderingSettingsOpen, setRenderingSettingsOpen] = useState(false);
  const closeRenderingSettings = useCallback(() => setRenderingSettingsOpen(false), []);

  // Legacy Reflective floors -> explicit Planar Reflector actors (each one undoable).
  const onConvertLegacyReflections = useCallback(async () => {
    const scene = runtimeRef?.current?.sceneView?.scene;
    const plan = planLegacyPlanarConversion(scene, world);
    const created = applyLegacyPlanarConversion(plan, placeEnvironment);
    if (created > 0 || worldHasMigratedPlanarReflector(world)) {
      if (rememberLegacyPlanarMigration(world)) setDirty?.(true);
    }
    notify(created
      ? `Created ${created} Planar Reflector${created === 1 ? '' : 's'} from Reflective surfaces`
      : 'No legacy Reflective floors to convert', { dialog: false });
    await alert(describeLegacyPlanarConversion(plan), { title: 'Convert Reflective Floors' });
  }, [alert, notify, placeEnvironment, runtimeRef, setDirty, world]);
  useLegacyPlanarAutoConvert({
    levelName,
    world,
    runtimeRef,
    placeEnvironment,
    notify,
    setDirty,
    isPlay: mode === 'play',
  });

  const onPackageGame = useCallback(async () => {
    await packageGameFromEditor({
      isPlay: mode === 'play',
      isDirty,
      saveAll,
      confirm,
      alert,
      notify,
      onUi: setPackageGameUi,
    });
  }, [alert, confirm, isDirty, mode, notify, saveAll]);

  const onLaunchGame = useCallback(async () => {
    try {
      await launchGameFromEditor({
        alert,
        editorSettings,
        levels,
        setStatus: notify,
      });
    } catch {
      /* alert already shown */
    }
  }, [alert, editorSettings, levels, notify]);

  useEffect(() => {
    const onChanged = (e) => {
      if (e?.detail) setAskFloatVisible(e.detail.floatVisible === true);
    };
    window.addEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchActiveProject();
        if (!cancelled && data?.project?.name) {
          setActiveProjectName(String(data.project.name));
        }
      } catch {
        /* projects API only on localhost dev server */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const levelLabel = String(levelName || world?.name || 'Untitled').trim() || 'Untitled';
  const sceneTitle = isDirty
    ? `${activeProjectName} / ${levelLabel} (unsaved changes)`
    : `${activeProjectName} / ${levelLabel}`;

  useEffect(() => {
    const prev = document.title;
    document.title = isDirty
      ? `${sceneTitle} • ${TOOL_DISPLAY_NAME}`
      : `${sceneTitle} — ${TOOL_DISPLAY_NAME}`;
    return () => { document.title = prev; };
  }, [sceneTitle, isDirty]);

  const afterProjectSwitch = useCallback(async (project, { statusMessage } = {}) => {
    setActiveProjectName(String(project?.name || 'BloodBound'));
    forgetTutorialReturn?.();
    resetEditorsForNewProject([dockApiRef?.current, toolDockApiRef?.current, getLiveToolDockApi()]);
    // group.api.close() can leave the dock flags behind.
    patch({
      materialEditorVisible: false,
      prefabEditorVisible: false,
      textureEditorVisible: false,
      particleEditorVisible: false,
      skyboxEditorVisible: false,
      lensflareEditorVisible: false,
      imageEditorVisible: false,
      charactersEditorVisible: false,
      animationEditorVisible: false,
      videoEditorVisible: false,
    });
    // Drop the previous project's level so shared GPU objects have no live borrowers.
    // Previews unmount after the selection clears; dispose only after that and after
    // the starter session has replaced the previous level.
    try {
      await releaseProjectPreviewBorrowers(clearSelection);
      bootstrapProjectEditorSession({
        applyLevelData,
        selectAsset: () => {},
        gridSize,
        statusMessage: 'Switching project…',
      });
    } catch {
      /* unload best-effort */
    }
    try {
      await isolateProjectAssetCaches();
      resetProjectAssetCaches?.();
    } catch {
      /* cache isolation best-effort */
    }
    try {
      await refreshRegistry?.();
    } catch {
      /* registry refresh best-effort */
    }
    let available = [];
    try {
      available = await listLevels();
      void refreshLevels?.();
    } catch {
      try {
        await refreshLevels?.();
      } catch {
        /* levels list best-effort */
      }
    }
    try {
      await refreshProjectArtTree?.();
    } catch {
      /* project-art best-effort */
    }
    const readyMsg = statusMessage || `Project “${project?.name || 'BloodBound'}” ready`;
    const restored = await restoreOrBootstrapProjectSession({
      available,
      loadLevel: loadLevelUnchecked,
      applyLevelData,
      selectAsset,
      statusMessage: readyMsg,
      onLoadFailed: (err) => notify(`Load failed: ${err.message}`),
    });
    if (restored.kind === 'loaded') notify(readyMsg);
  }, [applyLevelData, clearSelection, dockApiRef, forgetTutorialReturn, gridSize, loadLevelUnchecked, notify, patch, refreshLevels, refreshRegistry, resetProjectAssetCaches, selectAsset, toolDockApiRef]);

  const mayLeaveProject = useCallback((actionLabel) => allowProjectSwitch({
    actionLabel,
    confirmDiscardChanges,
    alert,
    unsavedClose,
  }), [alert, confirmDiscardChanges, unsavedClose]);

  const onOpenLevel = useCallback(async () => {
    let picked;
    try {
      picked = await pickOpenLevelFile({ title: 'Open Level' });
      void refreshLevels?.();
    } catch (err) {
      await alert(err.message || String(err), { title: 'Open Level failed', tone: 'warning' });
      return;
    }
    if (picked?.cancelled || !picked?.name) return;
    await loadLevel(picked.name);
  }, [alert, loadLevel, refreshLevels]);

  const onCreateProject = useCallback(async () => {
    const setup = await createProjectSetup();
    if (!setup?.name?.trim() || !setup?.parentDir?.trim()) return;
    // Asked after the choices, so cancelling them never drops anything.
    if (!(await mayLeaveProject('Create a new project'))) return;
    try {
      const data = await createEditorProject(setup.name.trim(), setup.parentDir.trim());
      const where = data.project?.projectDir || setup.parentDir;
      await afterProjectSwitch(data.project, {
        statusMessage: `Project “${data.project?.name || setup.name}” ready at ${where}`,
      });
      notify(`Project “${data.project?.name || setup.name}” ready at ${where}`);
    } catch (err) {
      await alert(err.message || String(err), { title: 'Create Project failed', tone: 'warning' });
    }
  }, [afterProjectSwitch, alert, createProjectSetup, mayLeaveProject, notify]);

  const onOpenProject = useCallback(async () => {
    let picked;
    try {
      picked = await pickOpenProjectFolder();
    } catch (err) {
      await alert(err.message || String(err), { title: 'Open Project failed', tone: 'danger' });
      return;
    }
    if (picked?.cancelled || !picked?.path) return;
    if (!(await mayLeaveProject('Open another project'))) return;
    try {
      const data = await openEditorProject({ projectDir: picked.path });
      await afterProjectSwitch(data.project, {
        statusMessage: `Opened project “${data.project?.name || 'BloodBound'}”`,
      });
      notify(`Opened project “${data.project?.name || 'BloodBound'}”.`);
    } catch (err) {
      await alert(err.message || String(err), { title: 'Open Project failed', tone: 'warning' });
    }
  }, [afterProjectSwitch, alert, mayLeaveProject, notify]);

  const isPlay = mode === 'play';
  const hasSelection = selectedActorIds.length > 0;
  const activeId = activeNamedLayout?.id || factoryLayoutId;
  const isFactory = activeId === factoryLayoutId;
  const canSaveActive = !isFactory && !activeNamedLayout?.protected;

  const onSaveLayout = async () => {
    const result = saveLayout();
    if (!result.ok && result.error === 'protected') {
      await alert(
        'The Default layout is protected. Rearranging autosaves to Autosaved, or use Save Layout As for a custom name.',
        { title: 'Protected Layout' },
      );
    }
  };

  const onSaveLayoutAs = async () => {
    const name = await prompt('Save layout as:', {
      title: 'Save Layout As',
      initialValue: layoutDirty ? `${activeNamedLayout?.name || 'Layout'} Copy` : 'My Layout',
    });
    const trimmed = name?.trim();
    if (!trimmed) return;
    const result = saveLayoutAs(trimmed);
    if (!result.ok) {
      if (result.error === 'reserved-name') {
        await alert('That name is reserved for the factory Default layout.', { title: 'Reserved Name' });
      } else if (result.error === 'empty-name') {
        await alert('Enter a layout name.', { title: 'Layout Name' });
      }
    }
  };

  const onRenameLayout = async () => {
    if (isFactory || activeNamedLayout?.protected) {
      await alert('The Default layout cannot be renamed.', { title: 'Protected Layout' });
      return;
    }
    const name = await prompt('Rename layout:', {
      title: 'Rename Layout',
      initialValue: activeNamedLayout?.name || '',
    });
    const trimmed = name?.trim();
    if (!trimmed) return;
    renameNamedLayout(activeId, trimmed);
  };

  const onDeleteLayout = async () => {
    if (isFactory || activeNamedLayout?.protected) {
      await alert('The Default layout cannot be deleted.', { title: 'Protected Layout' });
      return;
    }
    const ok = await confirm(
      `Delete layout “${activeNamedLayout?.name}”? This cannot be undone.`,
      { title: 'Delete Layout', confirmLabel: 'Delete' },
    );
    if (!ok) return;
    deleteNamedLayout(activeId);
  };

  const onResetLayout = async () => {
    const ok = await confirm(
      'Reset to the factory Default layout? Unsaved arrangement changes will be discarded.',
      { title: 'Reset Layout', confirmLabel: 'Reset' },
    );
    if (!ok) return;
    resetLayout();
  };

  return (
    <div className="bb-menubar">
      <Menu label="File">
        {(close) => (
          <>
            <Item
              label="New Level…"
              disabled={isPlay}
              close={close}
              helpId="file.newLevel"
              disabledReason="Unavailable during Play mode."
              onClick={async () => {
                const setup = await newMapSetup({
                  title: 'New Level',
                  initialFileName: 'untitled.json',
                  initialMapMode: 'additive',
                  initialSeedSky: true,
                });
                if (!setup) return;
                let picked;
                try {
                  picked = await pickSaveLevelFile({
                    title: 'Save New Level As',
                    fileName: setup.fileName || 'untitled.json',
                  });
                } catch (err) {
                  await alert(err.message || String(err), { title: 'New Level failed', tone: 'warning' });
                  return;
                }
                if (picked?.cancelled || !picked?.name) return;
                if (!(await confirmReplaceLevel(confirm, picked, {
                  note: 'Its checklist tasks will be cleared.',
                }))) return;
                await createNewMap({
                  fileName: picked.name,
                  mapMode: setup.mapMode,
                  seedLighting: setup.seedSky,
                });
              }}
            />
            <Item
              label="Open Level…"
              disabled={isPlay}
              close={close}
              helpId="file.openLevel"
              disabledReason="Unavailable during Play mode."
              onClick={() => { void onOpenLevel(); }}
            />
            <Item
              label="Create Project…"
              disabled={isPlay}
              close={close}
              helpId="file.createProject"
              disabledReason="Unavailable during Play mode."
              onClick={() => { void onCreateProject(); }}
            />
            <Item
              label="Open Project…"
              disabled={isPlay}
              close={close}
              helpId="file.openProject"
              disabledReason="Unavailable during Play mode."
              onClick={() => { void onOpenProject(); }}
            />
            <Sep />
            <Item label="Save Level" shortcut="Ctrl+S" disabled={isPlay} close={close} onClick={() => saveLevel()} helpId="toolbar.save" disabledReason="Unavailable during Play mode." />
            <Item label="Save Level As…" disabled={isPlay} close={close} onClick={() => saveLevelAs()} helpId="menu.saveAs" disabledReason="Unavailable during Play mode." />
            <Item label="Save All" shortcut="Ctrl+Shift+S" disabled={isPlay} close={close} onClick={() => saveAll()} helpId="menu.saveAll" disabledReason="Unavailable during Play mode." />
            <Item
              label="Reload Level"
              disabled={isPlay}
              close={close}
              onClick={() => loadLevel(levelName)}
              helpId="menu.reloadLevel"
              disabledReason="Unavailable during Play mode."
            />
            <SubMenu label="Open Recent">
              {(subClose) => {
                const done = () => {
                  subClose();
                  close();
                };
                if (!recentLevels.length) {
                  return (
                    <Item
                      label="No recent levels"
                      disabled
                      close={done}
                      helpId="file.openRecent"
                      disabledReason="Open or create a level to fill this list."
                    />
                  );
                }
                return (
                  <>
                    {recentLevels.map((name) => (
                      <Item
                        key={name}
                        label={name}
                        disabled={isPlay}
                        close={done}
                        checked={name === levelName}
                        onClick={() => { void loadLevel(name); }}
                        helpId="file.openRecent"
                        disabledReason="Unavailable during Play mode."
                      />
                    ))}
                  </>
                );
              }}
            </SubMenu>
          </>
        )}
      </Menu>

      <Menu label="Edit">
        {(close) => (
          <>
            <Item label="Undo" shortcut="Ctrl+Z" disabled={isPlay || !canUndo} close={close} onClick={() => undo()} helpId="toolbar.undo" disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Nothing to undo.'} />
            <Item label="Redo" shortcut="Ctrl+Y" disabled={isPlay || !canRedo} close={close} onClick={() => redo()} helpId="toolbar.redo" disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Nothing to redo.'} />
            <Sep />
            <Item
              label="Select All"
              shortcut="Ctrl+A"
              disabled={isPlay || !world?.actors?.length}
              close={close}
              onClick={() => selectAllActors()}
              helpId="menu.selectAll"
              disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Level has no actors.'}
            />
            <Item
              label="Deselect"
              shortcut="Esc"
              disabled={isPlay || !hasSelection}
              close={close}
              onClick={() => deselectAllActors()}
              helpId="menu.deselect"
              disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Nothing selected.'}
            />
            <Sep />
            <Item label="Duplicate" shortcut="Ctrl+D" disabled={isPlay || !hasSelection} close={close} onClick={() => duplicateSelected()} helpId="details.duplicate" disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Select actors first.'} />
            <Item label="Delete" shortcut="Del" disabled={isPlay || !hasSelection} close={close} onClick={() => deleteSelected()} helpId="details.delete" disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Select actors first.'} />
            <Sep />
            <Item
              label="Settings…"
              close={close}
              onClick={() => setSettingsOpen(true)}
              helpId="settings.dialog"
            />
            <Item
              label="Game Settings…"
              disabled={isPlay}
              close={close}
              onClick={() => setGameSettingsOpen(true)}
              helpId="menu.gameSettings"
              disabledReason="Unavailable during Play mode."
            />
          </>
        )}
      </Menu>

      <Menu label="Level">
        {(close) => (
          <>
            <Item
              label="Open Level Editor"
              close={close}
              onClick={() => setWorkspace('level')}
              helpId="workspace.level"
            />
            <Item
              label="Open Material Editor"
              close={close}
              onClick={() => openMaterialEditor()}
              helpId="workspace.materials"
            />
            <Item
              label="Open Prefab Editor"
              close={close}
              onClick={() => openPrefabEditor()}
            />
            <Item
              label="Open Texture Editor"
              close={close}
              onClick={() => openTextureEditor()}
              helpId="details.textureEditor"
            />
            <Item
              label="Open Visual FX"
              close={close}
              onClick={() => openParticleEditor()}
              helpId="menu.openParticleEditor"
            />
            <Item
              label="Open Sky Works"
              close={close}
              onClick={() => openSkyboxEditor()}
              helpId="workspace.skybox"
            />
            <Item
              label="Open Light Works"
              close={close}
              onClick={() => openLensflareEditor()}
              helpId="workspace.lensflare"
            />
            <Item
              label="Open Image Works"
              close={close}
              onClick={() => openImageEditor()}
              helpId="menu.openImageEditor"
            />
            <Item
              label="Open Project Art"
              close={close}
              onClick={() => setWorkspace('projectArt')}
              helpId="workspace.projectArt"
            />
            <Item
              label="Open AI Assets"
              close={close}
              onClick={() => setWorkspace('ai')}
              helpId="workspace.ai"
            />
            <Item
              label="Open Avatars"
              close={close}
              onClick={() => openCharactersEditor()}
              helpId="workspace.characters"
            />
            <Item
              label="Open Motion Shop"
              close={close}
              onClick={() => openAnimationEditor()}
              helpId="workspace.animation"
            />
            <Sep />
            <Item
              label="Rendering Settings…"
              disabled={isPlay}
              close={close}
              onClick={() => setRenderingSettingsOpen(true)}
              helpId="menu.renderingSettings"
              disabledReason="Unavailable during Play mode."
            />
            <Item
              label="Convert Reflective Floors to Planar Reflectors…"
              disabled={isPlay}
              close={close}
              onClick={onConvertLegacyReflections}
              disabledReason="Unavailable during Play mode."
            />
            <Item
              label="Launch Game"
              disabled={isPlay}
              close={close}
              onClick={() => { void onLaunchGame(); }}
              helpId="menu.launchGame"
              disabledReason="Unavailable during Play mode."
            />
            <Item
              label={isPlay ? 'Stop Play' : 'Play In Editor'}
              close={close}
              onClick={() => (isPlay ? stop() : play())}
              helpId={isPlay ? 'toolbar.stop' : 'menu.play'}
            />
          </>
        )}
      </Menu>

      <Menu label="View">
        {(close) => (
          <>
            <Item
              label="Focus Selection"
              shortcut="F"
              disabled={isPlay || !hasSelection}
              close={close}
              helpId="viewport.focus"
              disabledReason={isPlay ? 'Unavailable during Play mode.' : 'Select actors first.'}
              onClick={() => {
                window.dispatchEvent(new CustomEvent('bb:focus-selection'));
              }}
            />
            <Sep />
            <Item
              label="Smaller Grid"
              shortcut="["
              disabled={isPlay}
              close={close}
              onClick={() => cycleGridSize(-1)}
              helpId="toolbar.grid"
              disabledReason="Unavailable during Play mode."
            />
            <Item
              label={`Larger Grid (${gridSize})`}
              shortcut="]"
              disabled={isPlay}
              close={close}
              onClick={() => cycleGridSize(1)}
              helpId="toolbar.grid"
              disabledReason="Unavailable during Play mode."
            />
            <Item
              label="Grid Snap"
              shortcut="Shift+G"
              checked={gridSnap}
              disabled={isPlay}
              close={close}
              onClick={() => toggleGridSnap()}
              helpId="toolbar.gridSnap"
              disabledReason="Unavailable during Play mode."
            />
            <Sep />
            <SubMenu label="Viewport Layout">
              {(subClose) => {
                const done = () => {
                  subClose();
                  close();
                };
                const currentMode = readSharedViewportLayoutMode()
                  || layout.viewportView?.layoutMode
                  || 'single';
                return (
                  <>
                    {LAYOUT_MODE_OPTIONS.map((mode) => (
                      <Item
                        key={mode.id}
                        label={mode.label}
                        checked={currentMode === mode.id}
                        close={done}
                        onClick={() => setViewportLayoutMode(mode.id)}
                        helpId="viewport.layout"
                      />
                    ))}
                  </>
                );
              }}
            </SubMenu>
            <SubMenu label="Theme">
              {(subClose) => {
                const done = () => {
                  subClose();
                  close();
                };
                return (
                  <>
                    {colorThemes.map((theme) => (
                      <Item
                        key={theme.id}
                        label={theme.label}
                        checked={layout.colorTheme === theme.id}
                        close={done}
                        onClick={() => setColorTheme(theme.id)}
                        helpId="view.theme"
                      />
                    ))}
                    <Sep />
                    <Item
                      label="Edit Custom Theme…"
                      close={done}
                      onClick={() => {
                        setColorTheme('custom');
                        setCustomThemeOpen(true);
                      }}
                      helpId="view.theme"
                    />
                  </>
                );
              }}
            </SubMenu>
            {viewScales.map((entry) => (
              <Item
                key={entry.id}
                label={entry.label}
                checked={layout.uiScale === entry.id}
                close={close}
                onClick={() => setUiScale(entry.id)}
                helpId="settings.appearance"
              />
            ))}
            <Sep />
            <Item
              label={`${layout.engineContentVisible !== false ? 'Hide' : 'Show'} Engine Content`}
              close={close}
              onClick={() => patch({ engineContentVisible: layout.engineContentVisible === false })}
              helpId="panel.content"
            />
          </>
        )}
      </Menu>

      <Menu label="Tools">
        {(close) => (
          <>
            <Item
              label="Modular Piece Editor"
              close={close}
              onClick={() => {
                const opening = !isModularPieceEditorOpen();
                setModularPieceEditorOpen(true);
                holdKeysForOpenWindow('modular-pieces', { opening });
              }}
              helpId="tools.modularPieces"
            />
            <Item
              label="Line Producer"
              close={close}
              onClick={() => {
                const opening = !isLineProducerOpen();
                setLineProducerOpen(true);
                holdKeysForOpenWindow('line-producer', { opening });
              }}
              helpId="tools.lineProducer"
            />
            <Item
              label="Package Game"
              disabled={isPlay || isPackageGameRunning() || packageGameUi?.state === 'running'}
              close={close}
              onClick={() => { void onPackageGame(); }}
              helpId="tools.packageGame"
              disabledReason={isPlay ? 'Unavailable during Play mode.' : 'A package is already being built.'}
            />
          </>
        )}
      </Menu>

      <Menu label="Window">
        {(close) => (
          <>
            <Item
              label={`${layout.outlinerVisible ? 'Hide' : 'Show'} Scene Outliner`}
              close={close}
              onClick={() => togglePanel('outlinerVisible')}
              helpId="panel.outliner"
            />
            <Item
              label={`${layout.detailsVisible ? 'Hide' : 'Show'} Details`}
              close={close}
              onClick={() => togglePanel('detailsVisible')}
              helpId="panel.details"
            />
            <Item
              label={`${layout.worldSettingsVisible !== false ? 'Hide' : 'Show'} World Settings`}
              close={close}
              onClick={() => togglePanel('worldSettingsVisible')}
              helpId="panel.worldSettings"
            />
            <Item
              label={`${layout.contentVisible ? 'Hide' : 'Show'} Content Browser`}
              close={close}
              onClick={() => togglePanel('contentVisible')}
              helpId="panel.content"
            />
            <Item
              label={`${layout.assetViewerVisible ? 'Hide' : 'Show'} Asset Viewer`}
              close={close}
              onClick={() => togglePanel('assetViewerVisible')}
              helpId="panel.assetViewer"
            />
            <Item
              label={`${layout.tutorialsVisible ? 'Hide' : 'Show'} Academy`}
              close={close}
              onClick={() => togglePanel('tutorialsVisible')}
              helpId="panel.tutorials"
            />
            <Item
              label={`${layout.layersVisible ? 'Hide' : 'Show'} Layers`}
              close={close}
              onClick={() => togglePanel('layersVisible')}
              helpId="panel.layers"
            />
            <Item
              label={`${askFloatVisible ? 'Hide' : 'Show'} Ask ChatGPT…`}
              shortcut="Ctrl+Shift+/"
              close={close}
              onClick={() => toggleAskFloatVisible()}
              helpId="askChatgpt.toggle"
            />
            <Sep />
            <Item
              label="Maximize Active View"
              shortcut="Space"
              close={close}
              onClick={() => toggleMaximizeViewport()}
              helpId="viewport.maximize"
            />
            <Item
              label="Cascade"
              close={close}
              onClick={() => {
                const api = isToolDockWorkspace(layout.workspace)
                  ? (toolDockApiRef?.current || getLiveToolDockApi())
                  : (layout.workspace === 'level' ? dockApiRef?.current : null);
                const moved = cascadeFloatingWindows(api);
                if (moved > 0 && layout.workspace === 'level') persistDockLayout?.();
              }}
              helpId="menu.cascade"
            />
            <Sep />
            <SubMenu label="Layouts">
              {(subClose) => {
                const done = () => {
                  subClose();
                  close();
                };
                return (
                  <>
                    <Item
                      label="Save Layout"
                      disabled={!canSaveActive || !layoutDirty}
                      close={done}
                      onClick={onSaveLayout}
                      helpId="menu.layouts"
                    />
                    <Item label="Save Layout As…" close={done} onClick={onSaveLayoutAs} helpId="menu.layouts" />
                    <Sep />
                    {namedLayouts.map((entry) => (
                      <Item
                        key={entry.id}
                        label={`${entry.name}${entry.id === activeId && layoutDirty ? ' •' : ''}`}
                        checked={entry.id === activeId}
                        close={done}
                        onClick={() => loadNamedLayout(entry.id)}
                        helpId="menu.layouts"
                      />
                    ))}
                    <Sep />
                    <Item
                      label="Rename Layout…"
                      disabled={isFactory || activeNamedLayout?.protected}
                      close={done}
                      onClick={onRenameLayout}
                      helpId="menu.layouts"
                    />
                    <Item
                      label="Delete Layout…"
                      disabled={isFactory || activeNamedLayout?.protected}
                      close={done}
                      onClick={onDeleteLayout}
                      helpId="menu.layouts"
                    />
                    <Item label="Reset Layout" close={done} onClick={onResetLayout} helpId="menu.layouts" />
                  </>
                );
              }}
            </SubMenu>
          </>
        )}
      </Menu>

      <Menu label="Help">
        {(close) => (
          <>
            <Item
              label="Show Hover Help"
              checked={showHoverHelp}
              close={close}
              onClick={() => setShowHoverHelp(!showHoverHelp)}
              helpId="help.hoverHelp"
            />
            <Item
              label="Keyboard Shortcuts…"
              close={close}
              onClick={() => setShortcutsOpen(true)}
              helpId="help.shortcuts"
            />
            <Item
              label="Encyclopedia…"
              close={close}
              onClick={() => { openEncyclopedia(); }}
              helpId="help.encyclopedia"
            />
            <Item
              label="AI Usage…"
              close={close}
              onClick={() => setAiUsageOpen(true)}
              helpId="help.aiUsage"
            />
            <Sep />
            <Item
              label="Academy…"
              close={close}
              onClick={() => openTutorialsPanel()}
              helpId="panel.tutorials"
            />
            {tourActive ? (
              <Item
                label="Stop Academy Tour"
                close={close}
                onClick={() => { stopAcademyTour(); }}
                helpId="panel.tutorials.tour"
              />
            ) : (
              <Item
                label="Tour all Academy…"
                close={close}
                onClick={() => { void startAcademyTour(); }}
                helpId="panel.tutorials.tour"
              />
            )}
          </>
        )}
      </Menu>

      <div className="bb-menubar__identity" aria-label={`${TOOL_DISPLAY_NAME}, ${sceneTitle}`}>
        <img className="bb-menubar__product" src={TOOL_LOGO_URL} alt={TOOL_DISPLAY_NAME} draggable={false} />
        <div
          className="bb-menubar__scene"
          title={sceneTitle}
          aria-label={`Project ${activeProjectName}, level ${levelLabel}${isDirty ? ', unsaved changes' : ''}`}
        >
          <span className="bb-menubar__project">{activeProjectName}</span>
          <span className="bb-menubar__sep" aria-hidden="true">/</span>
          <span className="bb-menubar__level">{levelLabel}{isDirty ? ' •' : ''}</span>
        </div>
      </div>

      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      {aiUsageOpen ? (
        <AiUsageDialog
          open
          onClose={() => setAiUsageOpen(false)}
        />
      ) : null}
      <EncyclopediaDialog
        key={encyclopediaUi.session}
        open={encyclopediaUi.open}
        initialTermId={encyclopediaUi.termId}
        onClose={() => { closeEncyclopedia(); }}
      />
      <EditorSettingsDialog
        open={settingsOpen}
        onClose={closeSettings}
      />
      <GameSettingsDialog
        open={gameSettingsOpen}
        onClose={closeGameSettings}
      />
      <RenderingSettingsDialog
        open={renderingSettingsOpen}
        onClose={closeRenderingSettings}
      />
      {customThemeOpen ? (
        <ColorThemeDialog
          customTheme={layout.customTheme}
          onChange={setCustomTheme}
          onClose={() => setCustomThemeOpen(false)}
        />
      ) : null}
      <PackageGameDialog
        open={!!packageGameUi?.open}
        state={packageGameUi?.state || null}
        stage={packageGameUi?.stage || null}
        message={packageGameUi?.message || ''}
        percent={packageGameUi?.percent ?? null}
        outDir={packageGameUi?.outDir || null}
        onClose={() => setPackageGameUi(null)}
      />
    </div>
  );
}
