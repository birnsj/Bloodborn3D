import { ASK_CHATGPT_URL } from './askChatgptModel.js';

/**
 * Copy the prompt (and optionally prep image handoff) and open ChatGPT.
 * Does not call the OpenAI API; user signs in with Plus in the browser.
 * Images cannot be uploaded into chatgpt.com from BloodBound directly — they are
 * staged here so the user can paste/copy them into the ChatGPT tab.
 *
 * @param {string} prompt
 * @param {{ blob: Blob, mime?: string }[]} [images]
 * @returns {Promise<{
 *   ok: boolean,
 *   reason?: string,
 *   copied: boolean,
 *   opened: boolean,
 *   imageCount: number,
 *   imageCopied: boolean,
 * }>}
 */
export async function sendPromptToChatGPT(prompt, images = []) {
  const text = String(prompt ?? '').trim();
  const list = Array.isArray(images) ? images.filter((i) => i?.blob) : [];
  if (!text && list.length === 0) {
    return {
      ok: false,
      reason: 'empty',
      copied: false,
      opened: false,
      imageCount: 0,
      imageCopied: false,
    };
  }

  let copied = false;
  if (text) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
  }

  let opened = false;
  try {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      const win = window.open(ASK_CHATGPT_URL, '_blank', 'noopener,noreferrer');
      opened = Boolean(win);
    }
  } catch {
    opened = false;
  }

  // Single image + no text: put the image on the clipboard for an immediate paste.
  let imageCopied = false;
  if (!text && list.length === 1) {
    const result = await copyAskImageToClipboard(list[0].blob, list[0].mime);
    imageCopied = result.ok;
  }

  return {
    ok: true,
    copied,
    opened,
    imageCount: list.length,
    imageCopied,
  };
}

/** Copy only — no tab open. */
export async function copyAskPrompt(prompt) {
  const text = String(prompt ?? '').trim();
  if (!text) return { ok: false, reason: 'empty' };
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    /* fall through */
  }
  return { ok: false, reason: 'clipboard' };
}

/**
 * Copy one image for pasting into the ChatGPT browser tab.
 * @param {Blob} blob
 * @param {string} [mime]
 */
export async function copyAskImageToClipboard(blob, mime) {
  if (!blob) return { ok: false, reason: 'empty' };
  const type = String(mime || blob.type || 'image/png');
  try {
    if (typeof ClipboardItem === 'undefined'
      || typeof navigator === 'undefined'
      || !navigator.clipboard?.write) {
      return { ok: false, reason: 'clipboard' };
    }
    // Some browsers only accept image/png on the clipboard.
    let payload = blob;
    let payloadType = type;
    if (type !== 'image/png' && typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap);
        bitmap.close?.();
        payload = await new Promise((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
        });
        payloadType = 'image/png';
      } catch {
        payload = blob;
        payloadType = type;
      }
    }
    await navigator.clipboard.write([
      new ClipboardItem({ [payloadType]: payload }),
    ]);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'clipboard' };
  }
}
