import { useSyncExternalStore } from 'react';
import { failedDiskSaves, flushDiskSaves, subscribeDiskSaves } from './diskSaveQueue.js';

const snapshot = () => failedDiskSaves().join(', ');

/** Status bar warning while a note or checklist write has not reached the disk. */
export function DiskSaveNotice() {
  const failed = useSyncExternalStore(subscribeDiskSaves, snapshot, snapshot);
  if (!failed) return null;
  return (
    <span className="bb-statusbar__unsaved" role="alert">
      Not saved to disk: {failed}. Retrying.
      <button type="button" className="bb-btn bb-btn--tiny" onClick={() => void flushDiskSaves()}>
        Retry now
      </button>
    </span>
  );
}
