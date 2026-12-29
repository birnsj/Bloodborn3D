import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CONTENT_SCOPE_ENGINE,
  CONTENT_SCOPE_PROJECT,
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
} from '../../assets/projectEngineContent.js';
import { isValidFolderName } from '../../assets/contentFolders.js';
import {
  createPrefab,
  fetchPrefabDefinition,
  runAssetFolderOp,
  updatePrefab,
  uploadPrefabPreview,
} from '../../io/assetFileApi.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { enqueuePrefabThumbnailBake } from '../assets/prefabThumbnailBake.js';
import {
  actionFor,
  buildExportPlan,
  defaultDestinations,
  destinationScope,
  summarizeExport,
  validateDestinations,
} from './exportPlan.js';
import { runExport } from './exportWriter.js';

const exportApi = {
  createPrefab,
  fetchPrefab: fetchPrefabDefinition,
  updatePrefab,
  createFolder: runAssetFolderOp,
  bakeThumbnail: (asset, definition) => enqueuePrefabThumbnailBake(asset, definition, uploadPrefabPreview),
};

function FolderPicker({ label, value, folders, onChange, folderHelp }) {
  const [newName, setNewName] = useState('');
  const root = destinationScope(value) === CONTENT_SCOPE_PROJECT ? PROJECT_CONTENT_ROOT : ENGINE_CONTENT_ROOT;
  const options = [...new Set([root, value, ...folders.filter((f) => f === root || f.startsWith(`${root}/`))])]
    .sort((a, b) => a.localeCompare(b));
  const addFolder = () => {
    const name = newName.trim();
    if (!isValidFolderName(name)) return;
    onChange(`${value}/${name}`);
    setNewName('');
  };

  return (
    <div className="bb-modpiece-export__folder">
      <label className="bb-modpiece__field">
        <span className="bb-field__label">{label}</span>
        <select className="bb-select" value={value} onChange={(e) => onChange(e.target.value)} {...folderHelp}>
          {options.map((folder) => <option key={folder} value={folder}>{folder}</option>)}
        </select>
      </label>
      <input
        className="bb-input"
        value={newName}
        placeholder="New subfolder"
        aria-label={`New subfolder for ${label}`}
        {...helpProps('modularPiece.exportNewFolder')}
        onChange={(e) => setNewName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') addFolder();
        }}
      />
      <button type="button" className="bb-btn" disabled={!isValidFolderName(newName.trim())} onClick={addFolder} {...helpProps('modularPiece.exportAddFolder', isValidFolderName(newName.trim()) ? null : 'Type a folder name first.')}>
        Add
      </button>
    </div>
  );
}

export function ExportDialog({ rows, onClose, onExported }) {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const [scope, setScope] = useState(CONTENT_SCOPE_ENGINE);
  const [destinations, setDestinations] = useState(() => defaultDestinations(CONTENT_SCOPE_ENGINE));
  const [actions, setActions] = useState({});
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState(null);
  const running = Boolean(progress);
  const rootRef = useRef(null);

  // Keep keys in the dialog; starting an export disables the button that had them.
  useEffect(() => {
    rootRef.current?.focus();
  }, [running, result]);

  const onKeyDown = (event) => {
    if (event.key !== 'Escape' || running) return;
    event.stopPropagation();
    onClose();
  };

  const problems = validateDestinations(destinations);
  const plan = useMemo(
    () => buildExportPlan({ rows, registry, destinations }),
    [rows, registry, destinations],
  );
  const summary = summarizeExport({ plan, actions, registry });
  const conflicts = plan.items.filter((item) => item.conflict);
  const writes = summary.create + summary.overwrite;

  const chooseScope = (next) => {
    setScope(next);
    setDestinations(defaultDestinations(next));
    setActions({});
  };

  const run = async () => {
    const replacing = plan.items.filter((item) => actionFor(item, actions) === 'overwrite');
    if (replacing.length) {
      const names = replacing.slice(0, 8).map((item) => item.conflict.existingName).join(', ');
      const more = replacing.length > 8 ? `, and ${replacing.length - 8} more` : '';
      // The confirm box listens on the window, which keys from inside this dialog never reach.
      document.activeElement?.blur();
      const ok = await confirm(
        `Replace ${replacing.length} saved prefab(s): ${names}${more}? Their piece settings are replaced; placed copies stay linked.`,
        { title: 'Overwrite prefabs', confirmLabel: 'Overwrite', tone: 'danger' },
      );
      rootRef.current?.focus();
      if (!ok) return;
    }
    setProgress('Preparing…');
    try {
      const outcome = await runExport({
        plan,
        actions,
        destinations,
        registry,
        api: exportApi,
        onProgress: ({ index, total, name }) => setProgress(`Exporting ${index + 1} of ${total}: ${name}`),
      });
      onExported(outcome.exported);
      setResult(outcome);
    } catch (error) {
      setResult({ exported: [], failed: [{ name: 'Export', message: String(error?.message || error) }], skipped: 0 });
    } finally {
      await refreshRegistry().catch(() => {});
      setProgress('');
    }
  };

  return createPortal(
    <div ref={rootRef} className="bb-modpiece-export" role="presentation" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="bb-modpiece-export__card" role="dialog" aria-modal="true" aria-label="Export modular pieces">
        <header className="bb-dialog__header bb-modpiece-export__header">
          <h2 className="bb-dialog__title">Export {rows.length} {rows.length === 1 ? 'piece' : 'pieces'}</h2>
        </header>

        {result ? (
          <>
            <p>
              Exported {result.exported.length}. Skipped {result.skipped}. Failed {result.failed.length}.
              {result.exported.length ? ' Find them in the Content Browser.' : ''}
            </p>
            {result.failed.length ? (
              <ul className="bb-modpiece-export__list">
                {result.failed.map((failure) => (
                  <li key={failure.name} className="bb-modpiece__error">{failure.name}: {failure.message}</li>
                ))}
              </ul>
            ) : null}
            <footer className="bb-dialog__footer">
              <button type="button" className="bb-btn bb-btn--primary" onClick={onClose} {...helpProps('modularPiece.exportClose')}>Close</button>
            </footer>
          </>
        ) : (
          <>
            <fieldset disabled={running}>
              <legend>Destination</legend>
              {[[CONTENT_SCOPE_ENGINE, ENGINE_CONTENT_ROOT], [CONTENT_SCOPE_PROJECT, PROJECT_CONTENT_ROOT]]
                .map(([value, label]) => (
                  <label key={value} className="bb-modpiece__check">
                    <input type="radio" name="bb-modpiece-scope" checked={scope === value} onChange={() => chooseScope(value)} {...helpProps('modularPiece.exportDestination')} />
                    {label}
                  </label>
                ))}
              <FolderPicker
                label="Pieces folder"
                folderHelp={helpProps('modularPiece.exportPiecesFolder')}
                value={destinations.pieces}
                folders={registry?.folders || []}
                onChange={(pieces) => {
                  setDestinations({ pieces });
                  setActions({});
                }}
              />
              <p className="bb-muted">Pieces use the saved Engine Content measuring textures.</p>
            </fieldset>

            {problems.map((problem) => <p key={problem} className="bb-modpiece__error">{problem}</p>)}

            {conflicts.length ? (
              <fieldset disabled={running}>
                <legend>{conflicts.length} name {conflicts.length === 1 ? 'conflict' : 'conflicts'}</legend>
                <div className="bb-modpiece-export__all">
                  <button
                    type="button"
                    className="bb-btn"
                    {...helpProps('modularPiece.exportSkipAll')}
                    onClick={() => setActions(Object.fromEntries(conflicts.map((c) => [c.row.id, 'skip'])))}
                  >
                    Skip all
                  </button>
                  <button
                    type="button"
                    className="bb-btn"
                    {...helpProps('modularPiece.exportKeepAll')}
                    onClick={() => setActions(Object.fromEntries(conflicts.map((c) => [c.row.id, 'keep'])))}
                  >
                    Keep both for all
                  </button>
                  <button
                    type="button"
                    className="bb-btn"
                    {...helpProps('modularPiece.exportOverwriteAll')}
                    onClick={() => setActions(Object.fromEntries(conflicts.map((c) => [c.row.id, 'overwrite'])))}
                  >
                    Overwrite all
                  </button>
                </div>
                <ul className="bb-modpiece-export__list">
                  {conflicts.map((item) => (
                    <li key={item.row.id}>
                      <span>
                        {item.name}
                        {item.conflict.reason === 'previous'
                          ? ` (exported before as ${item.conflict.existingName})`
                          : ' (name already used)'}
                      </span>
                      <select
                        className="bb-select"
                        aria-label={`Conflict action for ${item.name}`}
                        {...helpProps('modularPiece.exportConflict')}
                        value={actionFor(item, actions)}
                        onChange={(e) => setActions((a) => ({ ...a, [item.row.id]: e.target.value }))}
                      >
                        <option value="skip">Skip</option>
                        <option value="keep">Keep both</option>
                        <option value="overwrite">Overwrite</option>
                      </select>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ) : null}

            {plan.invalid.length ? (
              <ul className="bb-modpiece-export__list">
                {plan.invalid.map((entry) => (
                  <li key={entry.rowId} className="bb-modpiece__error">Not exported, {entry.name}: {entry.message}</li>
                ))}
              </ul>
            ) : null}

            <p className="bb-modpiece-export__summary">
              Create {summary.create} · Overwrite {summary.overwrite} · Skip {summary.skip}
            </p>
            <footer className="bb-dialog__footer">
              <span role="status">{progress}</span>
              <button type="button" className="bb-btn" disabled={running} onClick={onClose} {...helpProps('modularPiece.exportCancel')}>Cancel</button>
              <button
                type="button"
                className="bb-btn bb-btn--primary"
                disabled={running || !writes || problems.length > 0}
                onClick={run}
                {...helpProps('modularPiece.exportConfirm')}
              >
                Export
              </button>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
