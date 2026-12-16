import { isQuietStatusMessage } from './dialogMessageTone.js';

/**
 * Update the toolbar/status string and, for non-quiet messages, show an editor dialog.
 * Pass `{ dialog: false }` to status-bar only, or `{ dialog: true }` to force a dialog.
 * Pass `{ allowDialogs: false }` (Settings → Show notice dialogs off) to suppress auto
 * notices; `{ dialog: true }` still forces a dialog.
 */
export function reportEditorMessage(setStatus, dialogs, message, options = {}) {
  const msg = String(message ?? '');
  setStatus(msg);
  if (!msg || !dialogs?.alert) return;
  if (options.dialog === false) return;
  if (options.allowDialogs === false && options.dialog !== true) return;
  if (options.dialog === true || !isQuietStatusMessage(msg)) {
    void dialogs.alert(msg, {
      title: options.title,
      tone: options.tone,
    });
  }
}
