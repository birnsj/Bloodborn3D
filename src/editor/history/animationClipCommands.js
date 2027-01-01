/**
 * Undoable Motion Shop clip-draft commands. The workspace owns the HistoryStack.
 */

export function clipDraftSnapshot(doc) {
  if (!doc) return null;
  return {
    duration: Number(doc.duration) || 0,
    tracks: (doc.tracks || []).map((track) => ({
      path: track.path,
      valueType: track.valueType,
      times: (track.times || []).slice(),
      values: (track.values || []).slice(),
    })),
  };
}

export function applyClipDraftSnapshot(doc, snapshot) {
  if (!doc || !snapshot) return doc;
  return {
    ...doc,
    duration: snapshot.duration,
    tracks: snapshot.tracks.map((track) => ({
      path: track.path,
      valueType: track.valueType,
      times: track.times.slice(),
      values: track.values.slice(),
    })),
  };
}

export function clipDraftEquals(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  if (Number(a.duration) !== Number(b.duration)) return false;
  const left = a.tracks || [];
  const right = b.tracks || [];
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const ta = left[i];
    const tb = right[i];
    if (ta.path !== tb.path || ta.valueType !== tb.valueType) return false;
    if ((ta.times || []).length !== (tb.times || []).length) return false;
    if ((ta.values || []).length !== (tb.values || []).length) return false;
    for (let t = 0; t < ta.times.length; t += 1) {
      if (ta.times[t] !== tb.times[t]) return false;
    }
    for (let v = 0; v < ta.values.length; v += 1) {
      if (ta.values[v] !== tb.values[v]) return false;
    }
  }
  return true;
}

/**
 * @param {{ getDoc: () => object, setDoc: (doc: object) => void }} host
 * @param {object} before
 * @param {object} after
 */
export function createClipDraftCommand(host, before, after) {
  return {
    do() {
      host.setDoc(applyClipDraftSnapshot(host.getDoc(), after));
    },
    undo() {
      host.setDoc(applyClipDraftSnapshot(host.getDoc(), before));
    },
  };
}
