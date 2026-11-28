/**
 * Session-only image attachments for Ask ChatGPT (not persisted; not credentials).
 * Shared by float + dock composers via in-memory store + CustomEvent.
 */

export const ASK_ATTACHMENTS_CHANGED_EVENT = 'bb:ask-chatgpt-attachments';
export const ASK_ATTACHMENT_MAX = 4;
export const ASK_ATTACHMENT_MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/** @type {{ id: string, name: string, mime: string, blob: Blob, url: string }[]} */
let attachments = [];

function emit() {
  try {
    window.dispatchEvent(new CustomEvent(ASK_ATTACHMENTS_CHANGED_EVENT, {
      detail: { attachments: getAskAttachments() },
    }));
  } catch {
    /* non-browser */
  }
}

export function getAskAttachments() {
  return attachments.slice();
}

export function clearAskAttachments() {
  for (const item of attachments) {
    try { URL.revokeObjectURL(item.url); } catch { /* ignore */ }
  }
  attachments = [];
  emit();
}

export function removeAskAttachment(id) {
  const next = [];
  for (const item of attachments) {
    if (item.id === id) {
      try { URL.revokeObjectURL(item.url); } catch { /* ignore */ }
    } else {
      next.push(item);
    }
  }
  attachments = next;
  emit();
}

function makeId() {
  return `ask-img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * @param {File|Blob} file
 * @param {string} [fallbackName]
 * @returns {{ ok: true, item: object } | { ok: false, reason: string }}
 */
export function addAskAttachment(file, fallbackName = 'image.png') {
  if (!file || typeof file !== 'object') {
    return { ok: false, reason: 'invalid' };
  }
  const mime = String(file.type || '').toLowerCase();
  if (!IMAGE_TYPES.has(mime)) {
    return { ok: false, reason: 'type' };
  }
  if (file.size > ASK_ATTACHMENT_MAX_BYTES) {
    return { ok: false, reason: 'size' };
  }
  if (attachments.length >= ASK_ATTACHMENT_MAX) {
    return { ok: false, reason: 'limit' };
  }
  const name = typeof file.name === 'string' && file.name
    ? file.name
    : fallbackName;
  const item = {
    id: makeId(),
    name,
    mime,
    blob: file,
    url: URL.createObjectURL(file),
  };
  attachments = [...attachments, item];
  emit();
  return { ok: true, item };
}

/** @param {FileList|File[]|Iterable<File|Blob>} list */
export function addAskAttachmentFiles(list) {
  const results = [];
  const files = list ? [...list] : [];
  for (const file of files) {
    if (attachments.length >= ASK_ATTACHMENT_MAX) {
      results.push({ ok: false, reason: 'limit' });
      break;
    }
    results.push(addAskAttachment(file));
  }
  return results;
}

export function isAskImageFile(file) {
  if (!file) return false;
  return IMAGE_TYPES.has(String(file.type || '').toLowerCase());
}
