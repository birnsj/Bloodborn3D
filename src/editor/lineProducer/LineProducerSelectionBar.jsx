import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { selectionSummary } from './lineProducerSelection.js';

export function LineProducerSelectionBar({
  selectedCount,
  hiddenCount,
  showSelected,
  bulkName,
  bulkFolder,
  onBulkName,
  onBulkFolder,
  onApplyBulk,
  onClearSelection,
  onToggleShowSelected,
  onUnlockSelected,
  onLockSelected,
}) {
  if (!selectedCount && !showSelected) return null;
  return (
    <div className="bb-lineprod__bulk" role="group" aria-label="Selected assets">
      <span>{selectionSummary(selectedCount, hiddenCount)}</span>
      <button
        type="button"
        className={`bb-btn${showSelected ? ' is-active' : ''}`}
        aria-pressed={showSelected}
        disabled={!selectedCount && !showSelected}
        onClick={onToggleShowSelected}
        {...helpProps('lineProducer.showSelected')}
      >
        Show Selected
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!selectedCount}
        onClick={onClearSelection}
        {...helpProps('lineProducer.clearSelection')}
      >
        Clear Selection
      </button>
      {selectedCount ? (
        <>
          <button
            type="button"
            className="bb-btn"
            onClick={onUnlockSelected}
            {...helpProps('lineProducer.unlockSelected')}
          >
            Unlock selected
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={onLockSelected}
            {...helpProps('lineProducer.lockSelected')}
          >
            Lock selected
          </button>
        </>
      ) : null}
      {selectedCount ? (
        <>
          <input
            value={bulkName}
            placeholder="Proposed name"
            aria-label="Bulk proposed name"
            onChange={(event) => onBulkName(event.target.value)}
          />
          <input
            value={bulkFolder}
            placeholder="Proposed folder"
            aria-label="Bulk proposed folder"
            onChange={(event) => onBulkFolder(event.target.value)}
          />
          <button type="button" className="bb-btn" onClick={onApplyBulk}>Apply to selected</button>
        </>
      ) : null}
    </div>
  );
}
