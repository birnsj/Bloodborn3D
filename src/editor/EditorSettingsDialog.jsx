import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from './EditorContext.jsx';
import { useEditorSettings } from './EditorSettingsContext.jsx';
import { useLayout } from './layout/LayoutContext.jsx';
import { DEFAULT_VIEW_SCALE } from './layout/viewScale.js';
import { useHoverHelp } from '../ui/hoverHelp/HoverHelpContext.jsx';
import { DEFAULT_HOVER_HELP_PREFS } from '../ui/hoverHelp/hoverHelpPrefs.js';
import { helpProps, tutorialProps } from '../ui/hoverHelp/helpProps.js';
import {
  Collapsible,
  CollapsibleGroup,
  CollapsibleGroupToolbar,
} from '../ui/Collapsible.jsx';
import { DISPLAY_MODES } from './viewport/viewportPrefs.js';
import {
  DEFAULT_EDITOR_SETTINGS,
  LIGHT_ICON_SIZE_RANGE,
  ROTATION_SNAP_INCREMENTS,
  SCALE_SNAP_INCREMENTS,
} from './editorSettingsPrefs.js';
import { GRID_EXTENT_PRESETS } from '../core/units.js';
import { MEASURE_DISPLAY_UNITS } from './viewport/measureTool.js';
import {
  CREATION_TOOLBAR_SCALE_MAX,
  CREATION_TOOLBAR_SCALE_MIN,
  CREATION_TOOLBAR_SCALE_STEP,
  DEFAULT_CREATION_TOOLBAR_PREFS,
  loadCreationToolbarPrefs,
  patchCreationToolbarPrefs,
} from './creation/creationToolbarPrefs.js';
import {
  clearOpenAiKey,
  fetchOpenAiStatus,
  saveOpenAiKey,
} from '../io/openaiClient.js';
import { fetchLlmStatus } from '../io/llmClient.js';
import {
  loadAskSpend,
  setAskCreditLoaded,
} from './askChatgpt/askChatgptSpend.js';
import { LocalAiSettingsSection } from './settings/LocalAiSettingsSection.jsx';
import { GameViewSettingsSection } from './settings/GameViewSettingsSection.jsx';
import { useDraggableDialog } from '../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../ui/WindowCloseButton.jsx';
import { ScrubNumberInput } from '../ui/ScrubNumberInput.jsx';
import { categoryRowQuery, settingsTextMatch } from './editorSettingsSearch.js';

const DISPLAY_MODE_LABELS = {
  lit: 'Lit',
  unlit: 'Unlit',
  untextured: 'Untextured',
  wireframe: 'Wireframe',
  'solid-edges': 'Solid + Edges',
};

function RangeRow({ label, hint, keywords, searchQuery = '', value, min, max, step, display, onChange }) {
  if (!settingsTextMatch(searchQuery, label, hint, keywords)) return null;
  return (
    <label className="bb-settings__row">
      <span className="bb-settings__label">
        {label}
        {hint ? <span className="bb-settings__hint">{hint}</span> : null}
      </span>
      <span className="bb-settings__control">
        <input
          type="range"
          className="bb-settings__range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="bb-settings__value">{display ?? value}</span>
      </span>
    </label>
  );
}

function ColorRow({ label, hint, keywords, searchQuery = '', value, onChange }) {
  if (!settingsTextMatch(searchQuery, label, hint, keywords)) return null;
  return (
    <label className="bb-settings__row bb-settings__row--color">
      <span className="bb-settings__label">
        {label}
        {hint ? <span className="bb-settings__hint">{hint}</span> : null}
      </span>
      <span className="bb-settings__control bb-settings__control--color">
        <input
          type="color"
          className="bb-settings__color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="bb-settings__value">{value}</span>
      </span>
    </label>
  );
}

function CheckRow({ label, hint, keywords, searchQuery = '', checked, onChange }) {
  if (!settingsTextMatch(searchQuery, label, hint, keywords)) return null;
  return (
    <label className="bb-settings__row bb-settings__row--check">
      <span className="bb-settings__label">
        {label}
        {hint ? <span className="bb-settings__hint">{hint}</span> : null}
      </span>
      <span className="bb-settings__control bb-settings__control--check">
        <input
          type="checkbox"
          className="bb-settings__check"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      </span>
    </label>
  );
}

function SelectRow({ label, hint, keywords, searchQuery = '', value, options, onChange }) {
  if (!settingsTextMatch(searchQuery, label, hint, keywords)) return null;
  return (
    <label className="bb-settings__row">
      <span className="bb-settings__label">
        {label}
        {hint ? <span className="bb-settings__hint">{hint}</span> : null}
      </span>
      <span className="bb-settings__control bb-settings__control--select">
        <select
          className="bb-input bb-settings__select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </span>
    </label>
  );
}

/**
 * Editor preferences (Edit → Settings…).
 * Portaled to document.body so UI-scale / dock chrome stay behind it.
 */
export function EditorSettingsDialog({ open, onClose }) {
  const {
    settings,
    patchSettings,
    resetSettings,
    saveSettingsAsDefault,
  } = useEditorSettings();
  const [openaiKeyDraft, setOpenaiKeyDraft] = useState('');
  const [openaiStatus, setOpenaiStatus] = useState({ hasKey: false, maskedKey: null });
  const [openaiBusy, setOpenaiBusy] = useState(false);
  const [openaiMessage, setOpenaiMessage] = useState('');
  const [openaiCreditDraft, setOpenaiCreditDraft] = useState('');
  const [localAiStatus, setLocalAiStatus] = useState(null);
  const [localAiBusy, setLocalAiBusy] = useState(false);
  const [localAiMessage, setLocalAiMessage] = useState('');
  const openaiCreditDraftRef = useRef('');
  const openaiKeyInputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    openaiCreditDraftRef.current = openaiCreditDraft;
    onCloseRef.current = onClose;
  });
  const {
    gridSize,
    setGridSize,
    gridSnap,
    setGridSnap,
    gridIncrements,
  } = useEditor();
  const {
    layout,
    patch,
    setUiScale,
    viewScales,
  } = useLayout();
  const {
    showHoverHelp,
    setShowHoverHelp,
    delayMs,
    setDelayMs,
  } = useHoverHelp();
  const [toolboxPrefs, setToolboxPrefs] = useState(() => loadCreationToolbarPrefs());
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);
  const filtering = Boolean(String(searchQuery || '').trim());
  const appearanceQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Appearance', 'ui', 'scale', 'image editor', 'project art'),
    [searchQuery],
  );
  const toolboxQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Creation toolbox', 'dock', 'toolbar'),
    [searchQuery],
  );
  const viewportQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Viewport', 'background', 'selection', 'display'),
    [searchQuery],
  );
  const gameViewQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Game View', 'g', 'hide', 'helpers'),
    [searchQuery],
  );
  const gridQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Grid', 'snap', 'rotation', 'scale'),
    [searchQuery],
  );
  const characterHeightsQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Character heights', 'adult', 'teenager', 'child', 'meshy', 'tripo'),
    [searchQuery],
  );
  const cameraQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Camera', 'orbit', 'fly', 'measure', 'pan'),
    [searchQuery],
  );
  const playQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'Play', 'look', 'window'),
    [searchQuery],
  );
  const generalQuery = useMemo(
    () => categoryRowQuery(searchQuery, 'General', 'hover', 'help'),
    [searchQuery],
  );
  const showOpenaiBlock = settingsTextMatch(
    searchQuery,
    'OpenAI (Ask)',
    'api',
    'key',
    'credits',
    'ask',
    'openai',
  );
  const showLocalAiBlock = settingsTextMatch(
    searchQuery,
    'Local AI',
    'ollama',
    'local',
    'model',
    'provider',
  );

  // Only when the dialog opens — do not depend on onClose identity (inline
  // lambdas from AppMenuBar re-create every render and were wiping the key field).
  useEffect(() => {
    if (!open) return undefined;
    setSearchQuery('');
    setToolboxPrefs(loadCreationToolbarPrefs());
    setOpenaiKeyDraft('');
    setOpenaiMessage('');
    setLocalAiMessage('');
    {
      let spend = loadAskSpend();
      if (spend.creditLoadedUsd == null) {
        spend = setAskCreditLoaded(5);
      }
      setOpenaiCreditDraft(
        spend.creditLoadedUsd != null ? String(spend.creditLoadedUsd) : '5',
      );
    }
    const focusId = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    let cancelled = false;
    (async () => {
      try {
        const st = await fetchOpenAiStatus();
        if (!cancelled) {
          setOpenaiStatus({
            hasKey: Boolean(st?.hasKey),
            maskedKey: st?.maskedKey || null,
          });
        }
      } catch {
        if (!cancelled) {
          setOpenaiStatus({ hasKey: false, maskedKey: null });
          setOpenaiMessage('OpenAI status unavailable (is the local server running?)');
        }
      }
      try {
        const llm = await fetchLlmStatus();
        if (!cancelled) setLocalAiStatus(llm);
      } catch {
        if (!cancelled) {
          setLocalAiStatus(null);
          setLocalAiMessage('Local AI status unavailable (is the local server running?)');
        }
      }
    })();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.clearTimeout(focusId);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const patchToolbox = (partial) => {
    const next = patchCreationToolbarPrefs(partial);
    setToolboxPrefs(next);
  };

  const onResetAll = () => {
    const next = resetSettings();
    setUiScale(DEFAULT_VIEW_SCALE);
    patch({ contentViewMode: 'grid' });
    setShowHoverHelp(DEFAULT_HOVER_HELP_PREFS.showHoverHelp);
    setDelayMs(DEFAULT_HOVER_HELP_PREFS.delayMs);
    setToolboxPrefs(patchCreationToolbarPrefs({
      dock: DEFAULT_CREATION_TOOLBAR_PREFS.dock,
      scale: DEFAULT_CREATION_TOOLBAR_PREFS.scale,
      offset: DEFAULT_CREATION_TOOLBAR_PREFS.offset,
      showAllShapes: DEFAULT_CREATION_TOOLBAR_PREFS.showAllShapes,
    }));
    if (next) {
      setGridSize(next.gridSize);
      setGridSnap(next.gridSnap);
      window.dispatchEvent(new CustomEvent('bb:set-all-display-modes', {
        detail: next.defaultDisplayMode,
      }));
    }
  };

  const onDisplayMode = (mode) => {
    patchSettings({ defaultDisplayMode: mode });
    window.dispatchEvent(new CustomEvent('bb:set-all-display-modes', { detail: mode }));
  };

  const { dialogRef, headerDragProps } = useDraggableDialog(open);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="bb-dialog-root" role="presentation">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Close settings"
        onClick={() => onClose?.()}
      />
      <div
        ref={dialogRef}
        className="bb-dialog bb-dialog--settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-settings-title"
      >
        <div
          className="bb-dialog__header bb-dialog__header--window"
          {...tutorialProps('settings.dialog')}
          {...headerDragProps}
        >
          <h2 id="bb-settings-title" className="bb-dialog__title">Editor Settings</h2>
          <WindowCloseButton onClick={() => onClose?.()} />
        </div>
        <div className={`bb-dialog__body bb-settings${filtering ? ' is-filtering' : ''}`}>
          <CollapsibleGroup showControls={false} storagePrefixes={['settings.']}>
            <div className="bb-settings__toolbar">
              <label className="bb-settings__search">
                <span className="bb-settings__search-label">Search</span>
                <input
                  ref={searchInputRef}
                  type="search"
                  className="bb-input bb-settings__search-input"
                  value={searchQuery}
                  placeholder="Filter settings…"
                  aria-label="Search settings"
                  spellCheck={false}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  {...helpProps('settings.search')}
                />
              </label>
              <CollapsibleGroupToolbar
                className="bb-collapse-group__actions bb-settings__collapse-toolbar"
                collapseHelpProps={helpProps('details.collapseAll')}
              />
            </div>

            <Collapsible
              title="Appearance"
              storageKey="settings.appearance"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <div {...tutorialProps('settings.appearance')}>
                <SelectRow
                  searchQuery={appearanceQuery}
                  label="UI scale"
                  hint="Same as View → UI Scale. Scales editor chrome (not browser zoom)."
                  value={String(layout.uiScale)}
                  options={viewScales.map((entry) => ({
                    value: String(entry.id),
                    label: entry.label,
                  }))}
                  onChange={(v) => setUiScale(Number(v))}
                />
                <SelectRow
                  searchQuery={appearanceQuery}
                  label="Asset browser view"
                  hint="Grid or list layout in the Asset Viewer."
                  value={layout.contentViewMode || 'grid'}
                  options={[
                    { value: 'grid', label: 'Grid' },
                    { value: 'list', label: 'List' },
                  ]}
                  onChange={(v) => patch({ contentViewMode: v })}
                />
                <CheckRow
                  searchQuery={appearanceQuery}
                  label="Open floating windows already tabbed"
                  hint="Off (default): Texture, Material, and Image Editor open as floating windows. On: they open as dock tabs beside the Viewport (and redock the next time you open them). Layers always floats and ignores this."
                  checked={settings.openAlreadyTabbed === true}
                  onChange={(v) => patchSettings({ openAlreadyTabbed: v })}
                />
                <div {...helpProps('settings.showLevelProjectArt')}>
                  <CheckRow
                    searchQuery={appearanceQuery}
                    label="Show Project Art under Content Browser"
                    hint="On (default): the Level Editor Content Browser panel also shows Project Art below the folder tree. Drag an image anywhere in the Level Editor to open the floating preview."
                    keywords="project art content browser images preview generation"
                    checked={settings.showLevelProjectArt !== false}
                    onChange={(v) => patchSettings({ showLevelProjectArt: v })}
                  />
                </div>
                <div {...helpProps('settings.showNoticeDialogs')}>
                  <CheckRow
                    searchQuery={appearanceQuery}
                    label="Show notice dialogs"
                    hint="On (default): important status messages also open a Notice dialog. Off: those messages stay on the status bar only. Confirm, spend-approval, and prompt dialogs are unchanged."
                    keywords="notice alert popup dialog toast status"
                    checked={settings.showNoticeDialogs !== false}
                    onChange={(v) => patchSettings({ showNoticeDialogs: v })}
                  />
                </div>
              </div>
            </Collapsible>

            <Collapsible
              title="Creation toolbox"
              storageKey="settings.creationToolbar"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <div {...tutorialProps('settings.creationToolbar')}>
                <SelectRow
                  searchQuery={toolboxQuery}
                  label="Dock"
                  hint="Flush edge strip (top / left / right / bottom) or Floating. Drag the handle into the viewport to undock, or to an edge to dock. Close Settings to see it."
                  value={toolboxPrefs.dock}
                  options={[
                    { value: 'left', label: 'Left side (default)' },
                    { value: 'right', label: 'Right side' },
                    { value: 'top', label: 'Top' },
                    { value: 'bottom', label: 'Bottom' },
                    { value: 'float', label: 'Floating' },
                  ]}
                  onChange={(v) => patchToolbox({ dock: v })}
                />
                <RangeRow
                  searchQuery={toolboxQuery}
                  label="Toolbox scale"
                  hint="Scales category and tool button size (strip thickness follows)."
                  min={CREATION_TOOLBAR_SCALE_MIN}
                  max={CREATION_TOOLBAR_SCALE_MAX}
                  step={CREATION_TOOLBAR_SCALE_STEP}
                  value={toolboxPrefs.scale}
                  display={`${Math.round(toolboxPrefs.scale * 100)}%`}
                  onChange={(v) => patchToolbox({ scale: v })}
                />
                <CheckRow
                  searchQuery={toolboxQuery}
                  label="Show all shapes"
                  hint="Off (default): Geometry lists the main builders (box, wall, floor, stairs…) plus a short primitive set. On: every brush, arch, and procedural shape."
                  checked={toolboxPrefs.showAllShapes === true}
                  onChange={(v) => patchToolbox({ showAllShapes: v })}
                />
              </div>
            </Collapsible>

            <Collapsible
              title="Viewport"
              storageKey="settings.viewport"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <SelectRow
                searchQuery={viewportQuery}
                label="Display mode"
                hint="Shading for all viewport panes (also on each pane’s chrome)."
                value={settings.defaultDisplayMode}
                options={DISPLAY_MODES.map((id) => ({
                  value: id,
                  label: DISPLAY_MODE_LABELS[id] || id,
                }))}
                onChange={onDisplayMode}
              />
              <ColorRow
                searchQuery={viewportQuery}
                label="Background"
                hint="3D viewport clear color."
                value={settings.viewportBackground}
                onChange={(v) => patchSettings({ viewportBackground: v })}
              />
              <ColorRow
                searchQuery={viewportQuery}
                label="Grid major"
                hint="Primary construction-grid lines."
                value={settings.viewportGridMajor}
                onChange={(v) => patchSettings({ viewportGridMajor: v })}
              />
              <ColorRow
                searchQuery={viewportQuery}
                label="Grid minor"
                hint="Secondary construction-grid lines."
                value={settings.viewportGridMinor}
                onChange={(v) => patchSettings({ viewportGridMinor: v })}
              />
              <ColorRow
                searchQuery={viewportQuery}
                label="Selection"
                hint="Selection box outline in the viewport."
                value={settings.viewportSelection}
                onChange={(v) => patchSettings({ viewportSelection: v })}
              />
              {settingsTextMatch(
                viewportQuery,
                'Selection opacity',
                'How strongly the selection color tints a selected face or object.',
              ) ? (
                <label className="bb-settings__row">
                  <span className="bb-settings__label">
                    Selection opacity
                    <span className="bb-settings__hint">
                      How strongly the selection color tints a selected face or object (percent).
                      Drag sideways or click to type.
                    </span>
                  </span>
                  <span className="bb-settings__control">
                    <ScrubNumberInput
                      className="bb-input"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round((settings.selectionOpacity ?? 0.5) * 100)}
                      onChange={(v) => patchSettings({
                        selectionOpacity: Math.min(1, Math.max(0, Math.round(v) / 100)),
                      })}
                      aria-label="Selection opacity"
                    />
                    <span className="bb-settings__value">%</span>
                  </span>
                </label>
              ) : null}
              <ColorRow
                searchQuery={viewportQuery}
                label="Subtract / cutter"
                hint="Translucent subtractive brush volume."
                value={settings.viewportSubtract}
                onChange={(v) => patchSettings({ viewportSubtract: v })}
              />
              {settingsTextMatch(
                viewportQuery,
                'Light icon size',
                'How large the 2D light icons draw in the viewports, in screen pixels.',
              ) ? (
                <label
                  className="bb-settings__row"
                  {...helpProps('toolbar.lightIconSize')}
                >
                  <span className="bb-settings__label">
                    Light icon size
                    <span className="bb-settings__hint">
                      How large the 2D light icons draw in the viewports (pixels).
                      Drag sideways or click to type.
                    </span>
                  </span>
                  <span className="bb-settings__control">
                    <ScrubNumberInput
                      className="bb-input"
                      min={LIGHT_ICON_SIZE_RANGE.min}
                      max={LIGHT_ICON_SIZE_RANGE.max}
                      step={1}
                      value={settings.lightIconSize ?? DEFAULT_EDITOR_SETTINGS.lightIconSize}
                      onChange={(v) => patchSettings({ lightIconSize: Math.round(v) })}
                      aria-label="Light icon size"
                    />
                    <span className="bb-settings__value">px</span>
                  </span>
                </label>
              ) : null}
              {settingsTextMatch(
                viewportQuery,
                'Subtract fill opacity',
                'How strong the translucent subtract fill is (percent).',
              ) ? (
                <label
                  className="bb-settings__row"
                  {...helpProps('toolbar.subtractOpacity')}
                >
                  <span className="bb-settings__label">
                    Subtract fill opacity
                    <span className="bb-settings__hint">
                      How strong the translucent subtract fill is (percent).
                      Visibility is per pane in the viewport Show menu.
                      Drag sideways or click to type.
                    </span>
                  </span>
                  <span className="bb-settings__control">
                    <ScrubNumberInput
                      className="bb-input"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round((settings.subtractVolumeOpacity ?? 0.14) * 100)}
                      onChange={(v) => patchSettings({
                        subtractVolumeOpacity: Math.min(1, Math.max(0, Math.round(v) / 100)),
                      })}
                      aria-label="Subtract fill opacity"
                    />
                    <span className="bb-settings__value">%</span>
                  </span>
                </label>
              ) : null}
            </Collapsible>

            <GameViewSettingsSection
              settings={settings}
              patchSettings={patchSettings}
              searchQuery={gameViewQuery}
              forceOpen={filtering ? true : null}
            />

            <Collapsible
              title="Grid"
              storageKey="settings.grid"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <SelectRow
                searchQuery={gridQuery}
                label="Grid size"
                hint="Construction grid step in editor units. Same as the Level toolbar."
                value={String(gridSize)}
                options={gridIncrements.map((n) => ({
                  value: String(n),
                  label: String(n),
                }))}
                onChange={(v) => setGridSize(Number(v))}
              />
              <SelectRow
                searchQuery={gridQuery}
                label="Grid extent"
                hint="How far the construction grid draws from the origin (meters). Same as the Level toolbar Extent control. Larger maps need a bigger extent."
                value={String(settings.gridExtentEditorUnits ?? 2400)}
                options={GRID_EXTENT_PRESETS.map((p) => ({
                  value: String(p.eu),
                  label: p.label,
                }))}
                onChange={(v) => patchSettings({ gridExtentEditorUnits: Number(v) })}
              />
              <CheckRow
                searchQuery={gridQuery}
                label="Grid snap"
                hint="Snap placement and gizmo move / rotate / scale. Same as Show → Grid snap."
                checked={gridSnap}
                onChange={(v) => setGridSnap(v)}
              />
              <SelectRow
                searchQuery={gridQuery}
                label="Rotation snap"
                hint="Gizmo rotate step in degrees when snap is on. Alt+drag duplicates (free rotate while Alt held)."
                value={String(settings.rotationSnapDegrees)}
                options={ROTATION_SNAP_INCREMENTS.map((n) => ({
                  value: String(n),
                  label: `${n}°`,
                }))}
                onChange={(v) => patchSettings({ rotationSnapDegrees: Number(v) })}
              />
              <SelectRow
                searchQuery={gridQuery}
                label="Scale snap"
                hint="Gizmo scale step when snap is on. Alt+drag duplicates (free scale while Alt held)."
                value={String(settings.scaleSnapIncrement)}
                options={SCALE_SNAP_INCREMENTS.map((n) => ({
                  value: String(n),
                  label: String(n),
                }))}
                onChange={(v) => patchSettings({ scaleSnapIncrement: Number(v) })}
              />
            </Collapsible>

            <Collapsible
              title="Character heights"
              storageKey="settings.characterHeights"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <RangeRow
                searchQuery={characterHeightsQuery}
                label="Adult eyes (m)"
                hint="Eye-line height for Character Age Adult. Measuring bar Adult line; import scales so eyes hit this mark (default 1.60 m)."
                min={0.5}
                max={2.5}
                step={0.01}
                value={settings.characterHeightAdultMeters}
                display={`${settings.characterHeightAdultMeters.toFixed(2)} m`}
                onChange={(v) => patchSettings({ characterHeightAdultMeters: v })}
              />
              <RangeRow
                searchQuery={characterHeightsQuery}
                label="Teenager eyes (m)"
                hint="Eye-line height for Character Age Teenager. Measuring bar Teenager line; import scales so eyes hit this mark."
                min={0.5}
                max={2.5}
                step={0.01}
                value={settings.characterHeightTeenagerMeters}
                display={`${settings.characterHeightTeenagerMeters.toFixed(2)} m`}
                onChange={(v) => patchSettings({ characterHeightTeenagerMeters: v })}
              />
              <RangeRow
                searchQuery={characterHeightsQuery}
                label="Child eyes (m)"
                hint="Eye-line height for Character Age Child. Measuring bar Child line; import scales so eyes hit this mark."
                min={0.5}
                max={2.5}
                step={0.01}
                value={settings.characterHeightChildMeters}
                display={`${settings.characterHeightChildMeters.toFixed(2)} m`}
                onChange={(v) => patchSettings({ characterHeightChildMeters: v })}
              />
            </Collapsible>

            <Collapsible
              title="Camera"
              storageKey="settings.camera"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <div {...tutorialProps('settings.camera')}>
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Orbit speed"
                  hint="How fast orbit turns."
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={settings.cameraOrbitSpeed}
                  display={settings.cameraOrbitSpeed.toFixed(2)}
                  onChange={(v) => patchSettings({ cameraOrbitSpeed: v })}
                />
                <div {...helpProps('settings.cameraDamping')}>
                  <RangeRow
                    searchQuery={cameraQuery}
                    label="Camera Damping"
                    hint="Coast after orbit and pan in editor 3D views. 0 stops when you release. Zoom does not coast."
                    keywords="damping floatiness lag coast inertia preview"
                    min={0}
                    max={100}
                    step={1}
                    value={settings.cameraOrbitFloatiness}
                    display={
                      settings.cameraOrbitFloatiness <= 0
                        ? '0'
                        : `${settings.cameraOrbitFloatiness}%`
                    }
                    onChange={(v) => patchSettings({ cameraOrbitFloatiness: v })}
                  />
                </div>
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Zoom speed"
                  hint="Mouse-wheel zoom rate."
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={settings.cameraOrbitZoomSpeed}
                  display={settings.cameraOrbitZoomSpeed.toFixed(2)}
                  onChange={(v) => patchSettings({ cameraOrbitZoomSpeed: v })}
                />
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Shift + middle-mouse pan"
                  hint="How fast Shift+middle-mouse pans the view. Plain middle-mouse measures. Default is fast (2.0)."
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={settings.cameraOrbitPanSpeed}
                  display={settings.cameraOrbitPanSpeed.toFixed(2)}
                  onChange={(v) => patchSettings({ cameraOrbitPanSpeed: v })}
                />
                <SelectRow
                  searchQuery={cameraQuery}
                  label="Measure units"
                  hint="Units shown while holding middle-mouse to measure. 100 editor units = 1 meter."
                  value={settings.measureDisplayUnit}
                  options={MEASURE_DISPLAY_UNITS.map((u) => ({
                    value: u.id,
                    label: u.label,
                  }))}
                  onChange={(v) => patchSettings({ measureDisplayUnit: v })}
                />
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Free-fly look sensitivity"
                  hint="Mouse look while RMB is held, or while flying with WASD / QE."
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={settings.cameraFlyLookSensitivity}
                  display={settings.cameraFlyLookSensitivity.toFixed(2)}
                  onChange={(v) => patchSettings({ cameraFlyLookSensitivity: v })}
                />
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Free-fly speed"
                  hint="WASD / QE move speed in editor units per second."
                  min={100}
                  max={1200}
                  step={10}
                  value={settings.cameraFlySpeed}
                  onChange={(v) => patchSettings({ cameraFlySpeed: v })}
                />
                <RangeRow
                  searchQuery={cameraQuery}
                  label="Free-fly boost"
                  hint="Shift multiplier while free-flying."
                  min={1}
                  max={5}
                  step={0.05}
                  value={settings.cameraFlyBoost}
                  display={settings.cameraFlyBoost.toFixed(2)}
                  onChange={(v) => patchSettings({ cameraFlyBoost: v })}
                />
                <CheckRow
                  searchQuery={cameraQuery}
                  label="Invert Y"
                  hint="Flips vertical look for orbit, free-fly, and Play."
                  checked={settings.cameraInvertY}
                  onChange={(v) => patchSettings({ cameraInvertY: v })}
                />
              </div>
            </Collapsible>

            <Collapsible
              title="Play"
              storageKey="settings.play"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <RangeRow
                searchQuery={playQuery}
                label="Look sensitivity"
                hint="Legacy editor overlay. Prefer World Settings → Play / Camera → Look sensitivity (saved on the level)."
                min={0.25}
                max={4}
                step={0.05}
                value={settings.playLookSensitivity}
                display={settings.playLookSensitivity.toFixed(2)}
                onChange={(v) => patchSettings({ playLookSensitivity: v })}
              />
              {settingsTextMatch(playQuery, 'Play', 'window', 'viewport', 'toolbar') ? (
                <p className="bb-settings__hint bb-settings__filter-keep" style={{ margin: '8px 0 0' }}>
                  Play window size is chosen from the Play ▾ menu on the level toolbar.
                  Fixed sizes open a separate browser window; In Editor · Full plays in the viewport.
                </p>
              ) : null}
            </Collapsible>

            {showLocalAiBlock ? (
              <Collapsible
                title="Local AI"
                storageKey="settings.localAi"
                defaultOpen
                forceOpen={filtering ? true : null}
              >
                <LocalAiSettingsSection
                  status={localAiStatus}
                  setStatus={setLocalAiStatus}
                  busy={localAiBusy}
                  setBusy={setLocalAiBusy}
                  message={localAiMessage}
                  setMessage={setLocalAiMessage}
                />
              </Collapsible>
            ) : null}

            {showOpenaiBlock ? (
              <Collapsible
                title="OpenAI (Ask)"
                storageKey="settings.openai"
                defaultOpen
                forceOpen={filtering ? true : null}
              >
                <div {...tutorialProps('settings.openai')}>
                  <p className="bb-settings__hint bb-settings__filter-keep" style={{ margin: '0 0 8px' }}>
                    API key for in-editor Ask replies (platform.openai.com — not ChatGPT Plus).
                    Stored under `.editor-local/openai.json` (gitignored). Localhost only.
                  </p>
                  <label className="bb-settings__row">
                    <span className="bb-settings__label">API key</span>
                    <span className="bb-settings__control" style={{ flex: 1, minWidth: 0 }}>
                      <input
                        ref={openaiKeyInputRef}
                        type="password"
                        className="bb-input"
                        style={{ width: '100%' }}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={openaiStatus.hasKey ? `Saved (${openaiStatus.maskedKey})` : 'sk-…'}
                        value={openaiKeyDraft}
                        disabled={openaiBusy}
                        onChange={(e) => setOpenaiKeyDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          e.currentTarget
                            .closest('.bb-collapse')
                            ?.querySelector('[data-bb-openai-save]')
                            ?.click();
                        }}
                      />
                    </span>
                  </label>
                  <div className="bb-settings__row bb-settings__filter-keep" style={{ gap: 6, justifyContent: 'flex-start' }}>
                    <button
                      type="button"
                      className="bb-btn bb-btn--active"
                      data-bb-openai-save
                      disabled={openaiBusy}
                      onClick={() => {
                        void (async () => {
                          const fromState = String(openaiKeyDraft || '').trim();
                          const fromDom = String(openaiKeyInputRef.current?.value || '').trim();
                          const key = fromState || fromDom;
                          if (!key) {
                            setOpenaiMessage('Paste an API key first.');
                            return;
                          }
                          setOpenaiBusy(true);
                          setOpenaiMessage('');
                          try {
                            const result = await saveOpenAiKey(key);
                            if (!result?.hasKey) {
                              throw new Error('Server did not confirm the key was saved.');
                            }
                            setOpenaiStatus({
                              hasKey: true,
                              maskedKey: result.maskedKey || null,
                            });
                            setOpenaiKeyDraft('');
                            setOpenaiMessage(`Key saved (${result.maskedKey}).`);
                          } catch (err) {
                            setOpenaiMessage(String(err?.message || err));
                          } finally {
                            setOpenaiBusy(false);
                          }
                        })();
                      }}
                    >
                      Save key
                    </button>
                    <button
                      type="button"
                      className="bb-btn bb-btn--ghost"
                      disabled={openaiBusy || !openaiStatus.hasKey}
                      onClick={() => {
                        void (async () => {
                          setOpenaiBusy(true);
                          setOpenaiMessage('');
                          try {
                            await clearOpenAiKey();
                            setOpenaiStatus({ hasKey: false, maskedKey: null });
                            setOpenaiKeyDraft('');
                            setOpenaiMessage('Key cleared.');
                          } catch (err) {
                            setOpenaiMessage(String(err?.message || err));
                          } finally {
                            setOpenaiBusy(false);
                          }
                        })();
                      }}
                    >
                      Clear key
                    </button>
                    <span className="bb-settings__hint">
                      {openaiStatus.hasKey
                        ? `Saved ${openaiStatus.maskedKey}`
                        : 'No key saved'}
                    </span>
                  </div>
                  <label className="bb-settings__row">
                    <span className="bb-settings__label">
                      Credits loaded ($)
                      <span className="bb-settings__hint">
                        What you bought on platform.openai.com (e.g. 5). OpenAI does not expose balance to project keys — Ask uses this to show “Left”.
                      </span>
                    </span>
                    <span className="bb-settings__control">
                      <ScrubNumberInput
                        className="bb-input"
                        min={0}
                        step={0.01}
                        value={openaiCreditDraft === '' ? 0 : Number(openaiCreditDraft)}
                        disabled={openaiBusy}
                        onChange={(v) => setOpenaiCreditDraft(String(v))}
                        onCommit={() => {
                          const next = setAskCreditLoaded(openaiCreditDraftRef.current);
                          setOpenaiCreditDraft(
                            next.creditLoadedUsd != null ? String(next.creditLoadedUsd) : '',
                          );
                        }}
                      />
                    </span>
                  </label>
                  {openaiMessage ? (
                    <p className="bb-settings__hint" style={{ margin: '6px 0 0' }}>{openaiMessage}</p>
                  ) : null}
                </div>
              </Collapsible>
            ) : null}

            <Collapsible
              title="General"
              storageKey="settings.general"
              defaultOpen
              forceOpen={filtering ? true : null}
            >
              <CheckRow
                searchQuery={generalQuery}
                label="Show Hover Help"
                hint="Same as Help → Show Hover Help."
                checked={showHoverHelp}
                onChange={(v) => setShowHoverHelp(v)}
              />
              <RangeRow
                searchQuery={generalQuery}
                label="Hover Help delay"
                hint="Milliseconds before a hover tip appears."
                min={100}
                max={2000}
                step={50}
                value={delayMs}
                display={`${delayMs} ms`}
                onChange={(v) => setDelayMs(v)}
              />
            </Collapsible>
          </CollapsibleGroup>
        </div>
        <div className="bb-dialog__footer">
          <button
            type="button"
            className="bb-btn"
            onClick={() => saveSettingsAsDefault({ gridSize, gridSnap })}
            title="Store the current settings as your personal defaults for Reset"
            {...helpProps('settings.saveAsDefault')}
          >
            Save as Default
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={onResetAll}
            title="Restore your saved defaults (or factory defaults if none saved)"
            {...helpProps('settings.resetDefaults')}
          >
            Reset Defaults
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            autoFocus
            onClick={() => onClose?.()}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
