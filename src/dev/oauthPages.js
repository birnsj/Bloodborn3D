/**
 * HTML pages the Node side serves to an OAuth browser tab (Tripo Studio, Google Drive).
 *
 * These are the only HTML responses built from request data. The Tripo one is served on the editor's own
 * origin, where injected script could call every dev API, so all dynamic text goes through the escapers here
 * and the page carries a policy that runs only the script we wrote.
 */
import { randomBytes } from 'node:crypto';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** JSON that cannot close the surrounding <script> element or break a JavaScript line. */
export function jsonForInlineScript(value) {
  return JSON.stringify(value ?? null).replace(
    /[<>&\u2028\u2029]/g,
    (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {string} bodyHtml trusted markup; escape every dynamic part before passing it in
 * @param {{ script?: string }} [options]
 */
export function sendOAuthPage(res, status, bodyHtml, { script = '' } = {}) {
  const nonce = randomBytes(16).toString('base64');
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  const scriptTag = script ? `<script nonce="${nonce}">${script}</script>` : '';
  res.end(`<!doctype html><html><head><meta charset="utf-8"><title>BloodBound</title></head><body>${bodyHtml}${scriptTag}</body></html>`);
}
