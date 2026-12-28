import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fetchAssetRegistry } from '../../io/assetFileApi.js';
import { fetchLineProducerApplyStatus, preflightLineProducerChanges } from '../../io/lineProducerApplyClient.js';
import { fetchLineProducerRules, saveLineProducerRules } from '../../io/lineProducerRulesClient.js';
import { fetchActiveProject } from '../../io/projectsClient.js';
import { planLineProducerApply } from '../../assets/lineProducerApply.js';
import { generateLineProducerProposals } from '../../assets/lineProducerGenerate.js';
import { lineProducerAiTargets } from '../../assets/lineProducerAi.js';
import { lineProducerVisualTargets } from '../../assets/lineProducerVisual.js';
import { requestLineProducerAiSuggestions } from './lineProducerAiActions.js';
import {
  getVisualTargetSnapshot,
  lineProducerVisualCostLabel,
  refreshVisualTarget,
  requestLineProducerVisualSuggestions,
  subscribeVisualTarget,
} from './lineProducerVisualActions.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { editorIdentity } from '../layout/editorIdentity.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useAssetReferences } from '../assets/useAssetReferences.js';
import { useWindowGeometry } from '../modularPieces/useWindowGeometry.js';
import {
  LINE_PRODUCER_KINDS,
  LINE_PRODUCER_KIND_LABELS,
} from '../../assets/lineProducerScan.js';
import { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT } from '../../assets/projectEngineContent.js';
import { LineProducerApplyDialog } from './LineProducerApplyDialog.jsx';
import { LineProducerHiddenApplyDialog } from './LineProducerHiddenApplyDialog.jsx';
import { LineProducerSelectionBar } from './LineProducerSelectionBar.jsx';
import { applyIdsForChoice, hiddenSelectedIds, selectionSummary } from './lineProducerSelection.js';
import { applyReviewedPlan, undoLastApplyAndSync } from './lineProducerApplyActions.js';
import { LineProducerInspector } from './LineProducerInspector.jsx';
import { LineProducerRulesDialog } from './LineProducerRulesDialog.jsx';
import { LineProducerTable } from './LineProducerTable.jsx';
import { detectLineProducerConflicts } from './lineProducerConflicts.js';
import { createLineProducerSession } from './lineProducerSession.js';
import {
  filterLineProducerRows,
  proposalFor,
  reviewTabCounts,
  rowHasProposal,
  sortLineProducerRows,
} from './lineProducerQuery.js';
import { createApplyStatusStore } from './applyStatusStore.js';
import { createProposalStore } from './proposalStore.js';
import { createRulesStore } from './rulesStore.js';
import { setLineProducerOpen } from './windowStore.js';
import './lineProducer.css';

const IDENTITY = editorIdentity('lineProducer');
const GEOMETRY = {
  storageKey: 'bb.lineProducer.window.v1',
  defaultGeometry: { x: 48, y: 64, w: 980, h: 680 },
  minW: 720,
  minH: 420,
};
const ROW_SIZE_KEY = 'bb.lineProducer.rowSize.v1';
const ROW_SIZE_MIN = 28;
const ROW_SIZE_MAX = 96;
const ROW_SIZE_STEP = 4;
const ROW_SIZE_DEFAULT = 28;

function clampRowSize(value) {
  const size = Number(value);
  if (!Number.isFinite(size)) return ROW_SIZE_DEFAULT;
  const stepped = Math.round(size / ROW_SIZE_STEP) * ROW_SIZE_STEP;
  return Math.min(ROW_SIZE_MAX, Math.max(ROW_SIZE_MIN, stepped));
}

function loadRowSize() {
  try {
    return clampRowSize(window.localStorage.getItem(ROW_SIZE_KEY));
  } catch {
    return ROW_SIZE_DEFAULT;
  }
}

const close = () => setLineProducerOpen(false);

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'unchanged', label: 'Unchanged' },
  { id: 'proposed', label: 'Proposed Changes' },
  { id: 'review', label: 'Needs Review' },
  { id: 'conflicts', label: 'Conflicts' },
];

const TAB_COUNT_KEY = {
  all: 'all',
  unchanged: 'unchanged',
  proposed: 'proposed',
  review: 'review',
  conflicts: 'conflicts',
};

export default function LineProducerWindow({ onFoldersRemoved }) {
  const rootRef = useRef(null);
  const {
    registry, folders, materialDefs, prefabDefs, revision, refreshRegistry, forgetAssetDefinitions,
  } = useAssetBrowser();
  const { findReferences } = useAssetReferences();
  const [session] = useState(() => createLineProducerSession());
  const [proposals] = useState(() => createProposalStore());
  const [rulesStore] = useState(() => createRulesStore());
  const [applyStatus] = useState(() => createApplyStatusStore());
  const scan = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const proposalMap = useSyncExternalStore(proposals.subscribe, proposals.getSnapshot, proposals.getSnapshot);
  const rules = useSyncExternalStore(rulesStore.subscribe, rulesStore.getSnapshot, rulesStore.getSnapshot);
  const applyUi = useSyncExternalStore(applyStatus.subscribe, applyStatus.getSnapshot, applyStatus.getSnapshot);
  const { canUndo, applyPlan, confirming, summary, applyError } = applyUi;
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [root, setRoot] = useState('');
  const [tab, setTab] = useState('all');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [pickedIds, setSelectedIds] = useState(() => new Set());
  // Deleted assets and another project's ids must not stay selected and block Apply.
  const selectedIds = useMemo(
    () => new Set(scan.rows.filter((row) => pickedIds.has(row.id)).map((row) => row.id)),
    [scan.rows, pickedIds],
  );
  const [activeId, setActiveId] = useState(null);
  // The project whose rules are being edited; a project switch closes the dialog.
  const [rulesProject, setRulesProject] = useState('');
  const [replaceManual, setReplaceManual] = useState(false);
  const [generateScope, setGenerateScope] = useState('all');
  const [bulkName, setBulkName] = useState('');
  const [bulkFolder, setBulkFolder] = useState('');
  const [showSelected, setShowSelected] = useState(false);
  const [rowSize, setRowSize] = useState(loadRowSize);
  const previewSize = Math.max(96, rowSize);
  const [hiddenChoice, setHiddenChoice] = useState(false);
  const [applyIds, setApplyIds] = useState(null);
  const [diskBlocked, setDiskBlocked] = useState([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiScope, setAiScope] = useState('review');
  const [visualScope, setVisualScope] = useState('review');
  const [aiProgress, setAiProgress] = useState(null);
  const [aiNote, setAiNote] = useState({ projectId: '', text: '' });
  const visionTarget = useSyncExternalStore(
    subscribeVisualTarget,
    getVisualTargetSnapshot,
    getVisualTargetSnapshot,
  );
  const aiRunRef = useRef(0);
  const aiAbortRef = useRef(null);

  // Closing the window unmounts it; an in-flight paid run must stop with it.
  useEffect(() => () => {
    aiRunRef.current += 1;
    aiAbortRef.current?.abort();
  }, []);

  // Settings can change while the window stays open.
  useEffect(() => {
    const refresh = () => { void refreshVisualTarget(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const getHostEl = useCallback(() => rootRef.current?.closest('.bb-app'), []);
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'line-producer',
    trayTitle: 'Line Producer',
    onTrayClose: close,
  });
  const geometry = useWindowGeometry({
    allowMove: chrome.allowMove,
    allowResize: chrome.allowResize,
    ...GEOMETRY,
  });

  const loadRules = useCallback(async () => {
    try {
      const data = await fetchLineProducerRules();
      rulesStore.setRules(data.rules);
    } catch {
      rulesStore.reset();
    }
  }, [rulesStore]);

  const loadApplyStatus = useCallback(async () => {
    try {
      const status = await fetchLineProducerApplyStatus();
      applyStatus.setCanUndo(status.canUndo);
    } catch {
      applyStatus.setCanUndo(false);
    }
  }, [applyStatus]);

  const syncProject = useCallback(async () => {
    try {
      const data = await fetchActiveProject();
      const project = data?.project || data || {};
      const changed = session.setProject(project.id || 'bloodbound', project.name || 'BloodBound');
      if (changed) {
        aiRunRef.current += 1;
        aiAbortRef.current?.abort();
        proposals.clear();
        rulesStore.reset();
        applyStatus.resetForProject();
        await loadRules();
        await loadApplyStatus();
      }
      return project;
    } catch {
      session.setProject('bloodbound', 'BloodBound');
      return { id: 'bloodbound', name: 'BloodBound' };
    }
  }, [applyStatus, loadApplyStatus, loadRules, proposals, rulesStore, session]);

  const runScan = useCallback(async () => {
    await syncProject();
    await loadRules();
    await loadApplyStatus();
    const started = session.beginScan();
    try {
      const nextRegistry = await fetchAssetRegistry();
      const applied = session.applyScan({
        token: started.token,
        projectId: started.projectId,
        registry: nextRegistry,
      });
      if (applied) proposals.seedFromRows(session.getSnapshot().rows);
      await refreshVisualTarget();
    } catch (err) {
      session.failScan(started.token, err?.message || 'Could not scan the project');
    }
  }, [loadApplyStatus, loadRules, proposals, session, syncProject]);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  useEffect(() => {
    if (!revision) return undefined;
    let cancelled = false;
    void (async () => {
      const before = session.getSnapshot().projectId;
      await syncProject();
      if (cancelled) return;
      const after = session.getSnapshot().projectId;
      if (before && after && before !== after) await runScan();
    })();
    return () => { cancelled = true; };
  }, [revision, runScan, session, syncProject]);

  const conflicts = useMemo(
    () => detectLineProducerConflicts(
      scan.rows,
      proposalMap,
      registry?.assets || [],
      selectedIds,
      registry?.folders || folders || [],
    ),
    [scan.rows, proposalMap, registry, selectedIds, folders],
  );

  const filtered = useMemo(() => sortLineProducerRows(
    filterLineProducerRows(scan.rows, { query, kind, root, tab, proposals: proposalMap, conflicts }),
    { key: sortKey, direction: sortDir, proposals: proposalMap, conflicts },
  ), [scan.rows, query, kind, root, tab, proposalMap, conflicts, sortKey, sortDir]);
  const hiddenIds = useMemo(() => hiddenSelectedIds(selectedIds, filtered), [selectedIds, filtered]);
  const visible = useMemo(
    () => (showSelected ? filtered.filter((row) => selectedIds.has(row.id)) : filtered),
    [filtered, showSelected, selectedIds],
  );

  const counts = useMemo(
    () => reviewTabCounts(scan.rows, proposalMap, conflicts),
    [scan.rows, proposalMap, conflicts],
  );
  const proposedCount = scan.rows.filter((row) => rowHasProposal(row, proposalMap)).length;
  const selectedCount = scan.rows.filter((row) => selectedIds.has(row.id)).length;
  const activeRow = scan.rows.find((row) => row.id === activeId) || null;
  const aiStatus = aiNote.projectId === scan.projectId ? aiNote.text : '';
  const selectedApplyChanges = scan.rows.filter((row) => {
    if (!selectedIds.has(row.id)) return false;
    const proposal = proposalFor(row, proposalMap);
    return proposal.proposedName !== row.name || proposal.proposedFolder !== row.folder;
  }).length;

  const openRules = async () => {
    try {
      const data = await fetchLineProducerRules();
      rulesStore.setRules(data.rules);
      setRulesProject(scan.projectId);
    } catch (err) {
      // Editing the defaults here would overwrite the saved rules.
      applyStatus.setApplyError(`Could not load the naming rules: ${err?.message || 'unknown error'}`);
    }
  };

  const onSort = (key) => {
    if (sortKey === key) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const onProposalChange = (id, patch) => {
    const row = scan.rows.find((item) => item.id === id);
    if (!row) return;
    const current = proposalFor(row, proposalMap);
    const lockOnly = Object.keys(patch).length === 1 && Object.prototype.hasOwnProperty.call(patch, 'rootLocked');
    proposals.setProposal(id, { ...current, ...patch }, { manual: lockOnly ? current.manual : true });
  };

  const setRootLock = (rows, rootLocked) => {
    const entries = rows.map((row) => {
      const current = proposalFor(row, proposalMap);
      return [row.id, { ...current, rootLocked }];
    });
    proposals.setMany(entries, { manual: false });
  };

  const setSelectedRootLock = (rootLocked) => {
    setRootLock(scan.rows.filter((row) => selectedIds.has(row.id)), rootLocked);
  };

  const setEligibleRootLock = (contentRoot, rootLocked) => {
    setRootLock(scan.rows.filter((row) => row.contentRoot === contentRoot), rootLocked);
  };

  const generateProposals = () => {
    if (aiBusy) return;
    const ids = generateScope === 'selected'
      ? scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id)
      : null;
    if (generateScope === 'selected' && !ids.length) return;
    const generated = generateLineProducerProposals(scan.rows, rules, {
      ids,
      registryAssets: registry?.assets || [],
      proposals: proposalMap,
      replaceManual,
    });
    proposals.applyGenerated(generated, { replaceManual });
  };

  const aiTargetRows = lineProducerAiTargets(scan.rows, rules, proposalMap, {
    ids: aiScope === 'selected'
      ? scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id)
      : null,
    replaceManual,
    scope: aiScope,
  });
  const aiTargetCount = aiTargetRows.length;
  const aiHiddenCount = aiScope === 'selected'
    ? aiTargetRows.filter((row) => hiddenIds.includes(row.id)).length
    : 0;
  const aiSubmitLabel = aiTargetCount
    ? `${aiTargetCount} asset${aiTargetCount === 1 ? '' : 's'}${aiHiddenCount ? ` (${aiHiddenCount} hidden by filters)` : ''}`
    : 'no assets';
  const visualTargetRows = lineProducerVisualTargets(scan.rows, rules, proposalMap, {
    ids: visualScope === 'selected'
      ? scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id)
      : null,
    replaceManual,
    scope: visualScope,
    materialDefs: materialDefs || {},
    prefabDefs: prefabDefs || {},
    registry,
  });
  const visualTargetCount = visualTargetRows.length;
  const visualHiddenCount = visualScope === 'selected'
    ? visualTargetRows.filter((row) => hiddenIds.includes(row.id)).length
    : 0;
  const visualSubmitLabel = visualTargetCount
    ? `${visualTargetCount} asset${visualTargetCount === 1 ? '' : 's'}${visualHiddenCount ? ` (${visualHiddenCount} hidden by filters)` : ''}`
    : 'no visual assets';
  const visualCostLabel = lineProducerVisualCostLabel({
    local: visionTarget.local,
    model: visionTarget.model,
    rows: visualTargetRows,
    rules,
    registryAssets: registry?.assets || [],
    materialDefs: materialDefs || {},
  });
  const visualModelLabel = visionTarget.model
    ? `${visionTarget.provider || 'model'} / ${visionTarget.model}`
    : (visionTarget.provider || 'No model selected');

  const cancelAiSuggestions = () => {
    aiRunRef.current += 1;
    aiAbortRef.current?.abort();
    setAiNote({ projectId: scan.projectId, text: 'Identification was cancelled.' });
  };

  const generateAiSuggestions = async () => {
    if (aiBusy || scan.scanning) return;
    const ids = aiScope === 'selected'
      ? scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id)
      : null;
    if (aiScope === 'selected' && !ids.length) return;
    const projectId = scan.projectId;
    const token = aiRunRef.current + 1;
    aiRunRef.current = token;
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiBusy(true);
    setAiProgress({ completed: 0, remaining: aiTargetCount, total: aiTargetCount });
    setAiNote({
      projectId,
      text: `Submitting ${aiSubmitLabel} to the chat model. Local models can take longer on a cold start.`,
    });
    try {
      const result = await requestLineProducerAiSuggestions({
        rows: scan.rows,
        rules,
        proposals: proposalMap,
        registryAssets: registry?.assets || [],
        materialDefs: materialDefs || {},
        ids,
        replaceManual,
        scope: aiScope,
        signal: controller.signal,
        shouldApply: () => token === aiRunRef.current && session.getSnapshot().projectId === projectId,
        onProgress: (progress) => {
          if (token !== aiRunRef.current) return;
          setAiProgress(progress);
        },
        onBatch: (generated) => {
          if (token !== aiRunRef.current) return;
          if (session.getSnapshot().projectId !== projectId) return;
          proposals.applyGenerated(generated, { replaceManual });
        },
      });
      if (token !== aiRunRef.current || session.getSnapshot().projectId !== projectId) return;
      const parts = [];
      if (result.count) parts.push(`Suggested names for ${result.count} asset${result.count === 1 ? '' : 's'}.`);
      if (result.costLabel) parts.push(result.costLabel);
      if (result.errors.length) parts.push(result.errors.join(' '));
      setAiNote({ projectId, text: parts.join(' ') || 'No AI suggestions were applied.' });
    } catch (err) {
      if (token !== aiRunRef.current || session.getSnapshot().projectId !== projectId) return;
      setAiNote({ projectId, text: err?.message || 'Could not get AI suggestions.' });
    } finally {
      if (aiAbortRef.current === controller) {
        setAiBusy(false);
        setAiProgress(null);
        aiAbortRef.current = null;
      }
    }
  };

  const identifyVisually = async () => {
    if (aiBusy || scan.scanning) return;
    const shown = visionTarget;
    const liveTarget = await refreshVisualTarget();
    if (liveTarget.provider !== shown.provider || liveTarget.model !== shown.model) {
      setAiNote({
        projectId: scan.projectId,
        text: 'The selected provider or model changed. Check the model shown, then identify again.',
      });
      return;
    }
    if (!liveTarget.supportsVision) {
      setAiNote({
        projectId: scan.projectId,
        text: liveTarget.reason || 'The selected model cannot see images.',
      });
      return;
    }
    const ids = visualScope === 'selected'
      ? scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id)
      : null;
    if (visualScope === 'selected' && !ids.length) return;
    const projectId = scan.projectId;
    const token = aiRunRef.current + 1;
    aiRunRef.current = token;
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiBusy(true);
    setAiProgress({ completed: 0, remaining: visualTargetCount, total: visualTargetCount });
    setAiNote({
      projectId,
      text: `Submitting ${visualSubmitLabel} to ${visualModelLabel}. Local models can take longer on a cold start.`,
    });
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: scan.rows,
        rules,
        proposals: proposalMap,
        registryAssets: registry?.assets || [],
        materialDefs: materialDefs || {},
        prefabDefs: prefabDefs || {},
        registry,
        ids,
        replaceManual,
        scope: visualScope,
        signal: controller.signal,
        shownTarget: { provider: liveTarget.provider, model: liveTarget.model },
        liveRow: (id) => session.getSnapshot().rows.find((item) => item.id === id) || null,
        shouldApply: () => token === aiRunRef.current && session.getSnapshot().projectId === projectId,
        onProgress: (progress) => {
          if (token !== aiRunRef.current) return;
          setAiProgress(progress);
        },
        onBatch: (generated) => {
          if (token !== aiRunRef.current) return;
          if (session.getSnapshot().projectId !== projectId) return;
          proposals.applyGenerated(generated, { replaceManual });
        },
      });
      if (token !== aiRunRef.current || session.getSnapshot().projectId !== projectId) return;
      const parts = [];
      if (result.count) parts.push(`Identified ${result.count} asset${result.count === 1 ? '' : 's'} visually.`);
      if (result.costLabel) parts.push(result.costLabel);
      if (result.errors.length) parts.push(result.errors.join(' '));
      setAiNote({ projectId, text: parts.join(' ') || 'No visual suggestions were applied.' });
    } catch (err) {
      if (token !== aiRunRef.current || session.getSnapshot().projectId !== projectId) return;
      setAiNote({ projectId, text: err?.message || 'Could not identify assets visually.' });
    } finally {
      if (aiAbortRef.current === controller) {
        setAiBusy(false);
        setAiProgress(null);
        aiAbortRef.current = null;
      }
    }
  };

  const chooseInterpretation = (id, which) => {
    const row = scan.rows.find((item) => item.id === id);
    if (!row) return;
    const current = proposalFor(row, proposalMap);
    const name = which === 'visual' ? current.visualName : current.metadataName;
    if (!name) return;
    const generated = generateLineProducerProposals(scan.rows, rules, {
      ids: [id],
      registryAssets: registry?.assets || [],
      proposals: proposalMap,
      replaceManual: true,
      overrides: {
        [id]: {
          name,
          folder: which === 'visual' ? (current.visualFolder || current.proposedFolder) : current.proposedFolder,
          reason: which === 'visual'
            ? (current.visualReason || 'Used the visual interpretation.')
            : (current.metadataReason || 'Used the metadata interpretation.'),
          rule: which === 'visual' ? 'Visual AI' : 'Metadata AI',
        },
      },
    });
    const next = generated[id];
    if (!next) return;
    proposals.setProposal(id, {
      ...current,
      ...next,
      visualName: current.visualName,
      visualFolder: current.visualFolder,
      visualReason: current.visualReason,
      metadataName: current.metadataName,
      metadataReason: current.metadataReason,
      conflictEvidence: current.conflictEvidence,
      previewUrl: current.previewUrl,
      previewSource: current.previewSource,
      needsReview: false,
    }, { manual: true });
  };

  const applyBulk = () => {
    const entries = scan.rows.filter((row) => selectedIds.has(row.id)).map((row) => {
      const current = proposalFor(row, proposalMap);
      return [row.id, {
        ...current,
        proposedName: bulkName.trim() ? bulkName : current.proposedName,
        proposedFolder: bulkFolder.trim() ? bulkFolder : current.proposedFolder,
      }];
    });
    proposals.setMany(entries, { manual: true });
  };

  const currentPlan = (ids) => planLineProducerApply({
    projectId: scan.projectId,
    scanProjectId: scan.projectId,
    rows: scan.rows,
    proposals: proposalMap,
    selectedIds: ids,
    registryAssets: registry?.assets || [],
    registryFolders: registry?.folders || folders || [],
  });

  const reviewApply = async (ids) => {
    const plan = currentPlan(ids);
    setApplyIds(ids);
    setDiskBlocked([]);
    applyStatus.setApplyError('');
    applyStatus.setApplyPlan(plan);
    if (!plan.canApply) return;
    try {
      const checked = await preflightLineProducerChanges(scan.projectId, plan.changes.map((change) => ({
        id: change.id,
        expectedName: change.expectedName,
        expectedFolder: change.expectedFolder,
        expectedPath: change.expectedPath,
        proposedName: change.proposedName,
        proposedFolder: change.proposedFolder,
        rootUnlocked: proposalFor(
          scan.rows.find((row) => row.id === change.id) || change,
          proposalMap,
        ).rootLocked === false,
      })));
      setDiskBlocked(checked.diskBlocked || []);
    } catch (err) {
      applyStatus.setApplyError(err?.message || 'Could not check the files for this apply.');
    }
  };

  const openApply = () => {
    if (scan.scanning || confirming || aiBusy) return;
    applyStatus.setApplyError('');
    if (hiddenIds.length) {
      setHiddenChoice(true);
      return;
    }
    void reviewApply([...selectedIds]);
  };

  const confirmApply = async () => {
    const plan = applyPlan;
    if (!plan?.canApply || applyStatus.getSnapshot().confirming) return;
    if (scan.scanning) {
      applyStatus.setApplyError('Wait for the project scan to finish before applying.');
      return;
    }
    applyStatus.setConfirming(true);
    applyStatus.setApplyError('');
    applyStatus.setSummary('');
    try {
      const done = await applyReviewedPlan({
        plan,
        projectId: scan.projectId,
        rows: scan.rows,
        proposals: proposalMap,
        selectedIds: applyIds || selectedIds,
        forgetAssetDefinitions,
        refreshRegistry,
        runScan,
      });
      applyStatus.setCanUndo(true);
      applyStatus.setApplyPlan(null);
      applyStatus.setSummary(done.summary);
    } catch (err) {
      applyStatus.setApplyError(err?.message || 'Could not apply the changes.');
    } finally {
      applyStatus.setConfirming(false);
    }
  };

  const undoLastApply = async () => {
    applyStatus.setApplyError('');
    if (scan.scanning || applyStatus.getSnapshot().confirming) {
      applyStatus.setApplyError('Wait for the current Line Producer operation to finish.');
      return;
    }
    applyStatus.setConfirming(true);
    applyStatus.setSummary('');
    try {
      const done = await undoLastApplyAndSync({
        projectId: scan.projectId,
        forgetAssetDefinitions,
        refreshRegistry,
        runScan,
      });
      applyStatus.setCanUndo(false);
      applyStatus.setSummary(done.summary);
      onFoldersRemoved?.(done.removedFolders);
    } catch (err) {
      applyStatus.setApplyError(err?.message || 'Could not undo the last apply.');
    } finally {
      applyStatus.setConfirming(false);
    }
  };

  return (
    <div className="bb-lineprod-layer">
      <section
        ref={rootRef}
        className={`bb-lineprod ${chrome.frameClassName}`}
        style={{
          ...chrome.applyFrameStyle(geometry.style),
          '--bb-lp-row-size': `${rowSize}px`,
          '--bb-lp-preview-size': `${previewSize}px`,
        }}
        tabIndex={-1}
        aria-label="Line Producer"
      >
        <header className="bb-lineprod__bar" onPointerDown={geometry.onDragStart}>
          <span className="bb-lineprod__icon" style={{ color: IDENTITY.color }} aria-hidden="true">
            <IDENTITY.Icon />
          </span>
          <span className="bb-lineprod__title">{IDENTITY.title}</span>
          <span className="bb-lineprod__phase">Names and folders</span>
          <WindowChromeButtons {...chrome.chromeProps} closeTitle="Close Line Producer" onClose={close} />
        </header>
        <div className="bb-lineprod__toolbar">
          <span className="bb-lineprod__project">{scan.projectName || 'Project'}</span>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy}
            onClick={() => { void runScan(); }}
            {...helpProps('lineProducer.scan')}
          >
            Scan Project
          </button>
          <input
            className="bb-lineprod__search"
            value={query}
            placeholder="Search"
            aria-label="Search assets"
            onChange={(event) => setQuery(event.target.value)}
            {...helpProps('lineProducer.search')}
          />
          <select
            value={kind}
            aria-label="Asset type"
            onChange={(event) => setKind(event.target.value)}
            {...helpProps('lineProducer.typeFilter')}
          >
            <option value="">All types</option>
            {LINE_PRODUCER_KINDS.map((value) => (
              <option key={value} value={value}>{LINE_PRODUCER_KIND_LABELS[value]}</option>
            ))}
          </select>
          <select
            value={root}
            aria-label="Content root"
            onChange={(event) => setRoot(event.target.value)}
            {...helpProps('lineProducer.rootFilter')}
          >
            <option value="">All content</option>
            <option value={PROJECT_CONTENT_ROOT}>Project Content</option>
            <option value={ENGINE_CONTENT_ROOT}>Engine Content</option>
          </select>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || !scan.rows.some((row) => row.contentRoot === PROJECT_CONTENT_ROOT)}
            onClick={() => setEligibleRootLock(PROJECT_CONTENT_ROOT, false)}
            {...helpProps('lineProducer.unlockProject')}
          >
            Unlock Project Content
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || !scan.rows.some((row) => row.contentRoot === PROJECT_CONTENT_ROOT)}
            onClick={() => setEligibleRootLock(PROJECT_CONTENT_ROOT, true)}
            {...helpProps('lineProducer.lockProject')}
          >
            Lock Project Content
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || !scan.rows.some((row) => row.contentRoot === ENGINE_CONTENT_ROOT)}
            onClick={() => setEligibleRootLock(ENGINE_CONTENT_ROOT, false)}
            {...helpProps('lineProducer.unlockEngine')}
          >
            Unlock Engine Content
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || !scan.rows.some((row) => row.contentRoot === ENGINE_CONTENT_ROOT)}
            onClick={() => setEligibleRootLock(ENGINE_CONTENT_ROOT, true)}
            {...helpProps('lineProducer.lockEngine')}
          >
            Lock Engine Content
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={() => { void openRules(); }}
            {...helpProps('lineProducer.rules')}
          >
            Rules
          </button>
          <select
            value={generateScope}
            aria-label="Proposal scope"
            onChange={(event) => setGenerateScope(event.target.value)}
          >
            <option value="all">All eligible</option>
            <option value="selected">Selected only</option>
          </select>
          <label className="bb-lineprod__replace">
            <input
              type="checkbox"
              checked={replaceManual}
              onChange={(event) => setReplaceManual(event.target.checked)}
            />
            Replace manual edits
          </label>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || (generateScope === 'selected' && selectedCount === 0)}
            onClick={generateProposals}
            {...helpProps('lineProducer.generate')}
          >
            Generate Proposals
          </button>
          <select
            value={aiScope}
            aria-label="AI suggestion scope"
            onChange={(event) => setAiScope(event.target.value)}
            {...helpProps('lineProducer.aiScope')}
          >
            <option value="selected">Selected assets</option>
            <option value="review">Needs Review assets</option>
            <option value="all">All eligible assets</option>
          </select>
          <span className="bb-lineprod__ai-count">AI: {aiSubmitLabel}</span>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy || scan.scanning || aiTargetCount === 0 || (aiScope === 'selected' && selectedCount === 0)}
            onClick={() => { void generateAiSuggestions(); }}
            {...helpProps('lineProducer.generateAi')}
          >
            {aiBusy ? 'Generating AI Suggestions…' : 'Generate AI Suggestions'}
          </button>
          <select
            value={visualScope}
            aria-label="Visual identification scope"
            onChange={(event) => setVisualScope(event.target.value)}
            {...helpProps('lineProducer.visualScope')}
          >
            <option value="selected">Selected assets</option>
            <option value="review">Needs Review assets</option>
            <option value="all">All eligible visual assets</option>
          </select>
          <span className="bb-lineprod__ai-count">Visual: {visualSubmitLabel}</span>
          <span className="bb-lineprod__ai-count">{visualModelLabel}</span>
          {visualCostLabel ? <span className="bb-lineprod__ai-count">{visualCostLabel}</span> : null}
          <button
            type="button"
            className="bb-btn"
            disabled={
              aiBusy
              || scan.scanning
              || visualTargetCount === 0
              || (visualScope === 'selected' && selectedCount === 0)
              || !visionTarget.supportsVision
            }
            title={visionTarget.supportsVision ? undefined : (visionTarget.reason || 'The selected model cannot see images.')}
            onClick={() => { void identifyVisually(); }}
            {...helpProps('lineProducer.identifyVisually')}
          >
            {aiBusy ? 'Identifying…' : 'Identify Visually'}
          </button>
          {!visionTarget.supportsVision && visionTarget.reason ? (
            <span className="bb-lineprod__ai-count">{visionTarget.reason}</span>
          ) : null}
          {aiBusy ? (
            <button
              type="button"
              className="bb-btn"
              onClick={cancelAiSuggestions}
              {...helpProps('lineProducer.cancelAi')}
            >
              Cancel AI
            </button>
          ) : null}
        </div>
        <div className="bb-lineprod__tabs">
          <div role="tablist" aria-label="Review filters">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={tab === item.id ? 'is-active' : ''}
                onClick={() => setTab(item.id)}
              >
                {item.label} ({counts[TAB_COUNT_KEY[item.id]]})
              </button>
            ))}
          </div>
          <label className="bb-lineprod__row-size">
            <span>Size</span>
            <input
              type="range"
              min={ROW_SIZE_MIN}
              max={ROW_SIZE_MAX}
              step={ROW_SIZE_STEP}
              value={rowSize}
              aria-label="Row and preview size"
              onChange={(event) => {
                const next = clampRowSize(event.target.value);
                setRowSize(next);
                try {
                  window.localStorage.setItem(ROW_SIZE_KEY, String(next));
                } catch {
                  /* keep the in-memory size */
                }
              }}
              {...helpProps('lineProducer.rowSize')}
            />
            <span>{rowSize}</span>
          </label>
        </div>
        <LineProducerSelectionBar
          selectedCount={selectedCount}
          hiddenCount={hiddenIds.length}
          showSelected={showSelected}
          bulkName={bulkName}
          bulkFolder={bulkFolder}
          onBulkName={setBulkName}
          onBulkFolder={setBulkFolder}
          onApplyBulk={applyBulk}
          onClearSelection={() => { setSelectedIds(new Set()); setShowSelected(false); }}
          onToggleShowSelected={() => setShowSelected((value) => !value)}
          onUnlockSelected={() => setSelectedRootLock(false)}
          onLockSelected={() => setSelectedRootLock(true)}
        />
        {scan.error ? <p className="bb-lineprod__error" role="alert">{scan.error}</p> : null}
        {applyError && !applyPlan ? <p className="bb-lineprod__error" role="alert">{applyError}</p> : null}
        {summary ? <p className="bb-lineprod__summary" role="status">{summary}</p> : null}
        {aiStatus ? <p className="bb-lineprod__summary" role="status">{aiStatus}</p> : null}
        {aiBusy && aiProgress ? (
          <p className="bb-lineprod__summary" role="status">
            AI progress: {aiProgress.completed} completed, {aiProgress.remaining} remaining.
          </p>
        ) : null}
        <LineProducerTable
          rows={visible}
          selectedIds={selectedIds}
          activeId={activeId}
          proposals={proposalMap}
          conflicts={conflicts}
          sortKey={sortKey}
          sortDir={sortDir}
          materialDefs={materialDefs}
          prefabDefs={prefabDefs}
          registry={registry}
          rowSize={rowSize}
          onSort={onSort}
          onToggle={(id) => {
            setSelectedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onToggleAll={(checked) => {
            setSelectedIds((prev) => {
              const next = new Set(prev);
              for (const row of visible) {
                if (checked) next.add(row.id);
                else next.delete(row.id);
              }
              return next;
            });
          }}
          onSelectRow={setActiveId}
          onProposalChange={onProposalChange}
          onToggleLock={(id, rootLocked) => onProposalChange(id, { rootLocked })}
        />
        <LineProducerInspector
          row={activeRow}
          proposals={proposalMap}
          conflict={activeRow ? conflicts[activeRow.id] : null}
          materialDefs={materialDefs}
          prefabDefs={prefabDefs}
          registry={registry}
          previewSize={previewSize}
          onProposalChange={onProposalChange}
          onFindReferences={(id) => { void findReferences(id); }}
          onChooseInterpretation={chooseInterpretation}
        />
        <footer className="bb-lineprod__footer">
          <span>{scan.rows.length} eligible</span>
          <span>{selectionSummary(selectedCount, hiddenIds.length)}</span>
          <span>{proposedCount} proposed</span>
          <span>{counts.conflicts} conflicts</span>
          <span className="bb-lineprod__preview-note">Only checked assets can be renamed or moved. Project Content starts unlocked. Engine Content starts locked. Unlock an Engine asset to move it between the two roots. Apply creates missing destination folders.</span>
          <button
            type="button"
            className="bb-btn"
            disabled={aiBusy}
            onClick={() => proposals.reset(scan.rows)}
            {...helpProps('lineProducer.reset')}
          >
            Reset Proposals
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={!canUndo || scan.scanning || confirming || aiBusy}
            onClick={() => { void undoLastApply(); }}
            {...helpProps('lineProducer.undo')}
          >
            Undo Last Apply
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={selectedApplyChanges === 0 || scan.scanning || confirming || aiBusy}
            onClick={openApply}
            {...helpProps('lineProducer.apply')}
          >
            Apply Changes
          </button>
        </footer>
        {rulesProject && rulesProject === scan.projectId ? (
          <LineProducerRulesDialog
            rules={rules}
            folders={folders || registry?.folders || []}
            onCancel={() => setRulesProject('')}
            onSave={async (next) => {
              const saved = await saveLineProducerRules(scan.projectId, next);
              rulesStore.setRules(saved.rules);
              setRulesProject('');
            }}
          />
        ) : null}
        {hiddenChoice ? (
          <LineProducerHiddenApplyDialog
            selectedCount={selectedCount}
            hiddenCount={hiddenIds.length}
            visibleCount={selectedCount - hiddenIds.length}
            onCancel={() => setHiddenChoice(false)}
            onApplyAll={() => { setHiddenChoice(false); void reviewApply([...selectedIds]); }}
            onApplyVisible={() => {
              setHiddenChoice(false);
              void reviewApply(applyIdsForChoice(selectedIds, filtered, 'visible'));
            }}
          />
        ) : null}
        {applyPlan ? (
          <LineProducerApplyDialog
            plan={applyPlan}
            confirming={confirming}
            error={applyError}
            diskBlocked={diskBlocked}
            onCancel={() => { if (!confirming) applyStatus.setApplyPlan(null); }}
            onConfirm={() => { void confirmApply(); }}
          />
        ) : null}
        <div className="bb-float-resize" role="separator" onPointerDown={geometry.onResizeStart} />
      </section>
    </div>
  );
}
