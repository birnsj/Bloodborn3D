/** Plain helpers that classify a status message (quiet vs dialog, and the dialog tone). */
export function isQuietStatusMessage(message) {
  const msg = String(message || '');
  if (!msg) return true;
  return /^(Ready|Edited|Undo:|Redo:|Loading |Importing |Creating |Created |Updated |New |Saved |Loaded |Nothing to save|Tutorial|Restored |Play mode|Edit mode restored|Play window|Moved |Renamed |Deleted |Copied |Duplicated )/i.test(msg);
}

export function toneForMessage(message) {
  const msg = String(message || '');
  if (/fail|error|denied|unsupported|not found|cannot|can't|invalid/i.test(msg)) {
    return 'danger';
  }
  if (/stop |select |before /i.test(msg)) return 'warning';
  return 'default';
}
