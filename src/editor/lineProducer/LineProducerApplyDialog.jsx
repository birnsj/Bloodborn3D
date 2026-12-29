import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';

function NameList({ title, items, empty, render }) {
  return (
    <section className="bb-lineprod-apply__section">
      <div className="bb-field-caption">{title}</div>
      {items.length ? (
        <ul>
          {items.map((item) => <li key={item.id}>{render(item)}</li>)}
        </ul>
      ) : <p>{empty}</p>}
    </section>
  );
}

export function LineProducerApplyDialog({
  plan,
  confirming,
  error,
  diskBlocked = [],
  onCancel,
  onConfirm,
}) {
  const blocked = plan?.blocked || [];
  const disk = diskBlocked || [];
  return (
    <div className="bb-lineprod-rules bb-lineprod-apply" role="dialog" aria-label="Confirm Line Producer apply">
      <header className="bb-dialog__header bb-dialog__header--window bb-lineprod-rules__bar">
        <h2 className="bb-dialog__title">Apply Line Producer changes</h2>
        <WindowCloseButton onClick={onCancel} title="Cancel apply" />
      </header>
      <div className="bb-dialog__body bb-lineprod-rules__body">
        <p>{plan?.selectedCount || 0} selected {(plan?.selectedCount || 0) === 1 ? 'asset' : 'assets'}.</p>
        <p>
          {plan?.renameCount || 0} display rename{(plan?.renameCount || 0) === 1 ? '' : 's'},
          {' '}{plan?.moveCount || 0} physical move{(plan?.moveCount || 0) === 1 ? '' : 's'},
          {' '}{plan?.createFolderCount || 0} folder{(plan?.createFolderCount || 0) === 1 ? '' : 's'} to create.
        </p>
        <NameList
          title="Changes to apply"
          items={plan?.changes || []}
          empty="No Line Producer changes are ready to apply."
          render={(item) => `${item.currentName} → ${item.proposedName} · ${item.currentFolder} → ${item.proposedFolder}`}
        />
        <NameList
          title="Content root changes"
          items={(plan?.changes || []).filter((item) => (
            String(item.currentFolder || '').split('/')[0] !== String(item.proposedFolder || '').split('/')[0]
          ))}
          empty="No assets change content root."
          render={(item) => `${item.currentName}: ${item.currentFolder} → ${item.proposedFolder}`}
        />
        <NameList
          title="Folders to create"
          items={(plan?.foldersToCreate || []).map((folder) => ({ id: folder, folder }))}
          empty="No new folders are needed."
          render={(item) => item.folder}
        />
        <NameList
          title="Skipped"
          items={plan?.skipped || []}
          empty="No selected assets were skipped."
          render={(item) => `${item.currentName || item.id}: ${item.reason}`}
        />
        <NameList
          title="Blocked"
          items={blocked}
          empty="No selected changes are blocked."
          render={(item) => `${item.currentName || item.id} → ${item.proposedName}: ${item.reason}`}
        />
        <NameList
          title="Disk validation"
          items={disk}
          empty="No disk problems were found."
          render={(item) => `${item.id}: ${item.reason}`}
        />
      </div>
      {error ? <p className="bb-lineprod__error" role="alert">{error}</p> : null}
      <footer className="bb-dialog__footer">
        <button type="button" className="bb-btn" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!plan?.canApply || confirming || disk.length > 0}
          onClick={onConfirm}
          {...helpProps('lineProducer.apply')}
        >
          Confirm Apply
        </button>
      </footer>
    </div>
  );
}
