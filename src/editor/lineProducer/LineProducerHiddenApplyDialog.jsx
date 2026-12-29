import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';

/** Shown when Apply would include selected rows the current filters hide. */
export function LineProducerHiddenApplyDialog({
  selectedCount,
  hiddenCount,
  visibleCount,
  onApplyAll,
  onApplyVisible,
  onCancel,
}) {
  return (
    <div
      className="bb-lineprod-rules bb-lineprod-apply"
      role="dialog"
      aria-label="Hidden selected assets"
    >
      <header className="bb-dialog__header bb-dialog__header--window bb-lineprod-rules__bar">
        <h2 className="bb-dialog__title">Some selected assets are hidden</h2>
        <WindowCloseButton onClick={onCancel} title="Cancel apply" />
      </header>
      <div className="bb-dialog__body bb-lineprod-rules__body">
        <p>
          {selectedCount} selected, and {hiddenCount} of them {hiddenCount === 1 ? 'is' : 'are'} hidden by the current filters.
        </p>
        <p>Apply will not change a hidden asset unless you choose to include it.</p>
      </div>
      <footer className="bb-dialog__footer">
        <button type="button" className="bb-btn" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="bb-btn"
          disabled={visibleCount < 1}
          onClick={onApplyVisible}
        >
          Apply visible selected assets only
        </button>
        <button type="button" className="bb-btn" onClick={onApplyAll}>
          Apply all selected assets
        </button>
      </footer>
    </div>
  );
}
