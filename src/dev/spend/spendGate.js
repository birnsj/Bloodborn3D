/**
 * The spend gate every paid provider goes through: one approval, one paid run.
 *
 * An estimate moves open → reserved → spent ('confirmed', or 'ambiguous' when it failed after it
 * was sent and may have been charged). It returns to open only when nothing reached the provider.
 *
 * `claimSpend` checks and reserves in one synchronous step, so two requests arriving together
 * cannot both pass while the first is still awaiting a CLI status or a key file.
 *
 * State lives on the provider's own estimate record (`spent`, `reservation`, `lastError`).
 */

const MESSAGES = {
  APPROVAL_REQUIRED: 'Paid generation requires confirmSpend: true',
  ESTIMATE_NOT_FOUND: 'Estimate not found or expired — estimate again',
  ESTIMATE_EXPIRED: 'Estimate expired — estimate again',
  SPEND_RESERVED: 'A run is already in progress for this estimate',
  SPEND_AMBIGUOUS:
    'An earlier run on this estimate failed after it was sent and may have been charged. '
    + 'Check your credits, then estimate again.',
  ALREADY_SPENT: 'This estimate was already used — estimate again',
};

/** Connection failures that happen before a single byte of the request is sent. */
const NEVER_CONNECTED = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** True only when a failed `fetch` certainly never delivered the request. */
export function requestNeverLeft(err) {
  return NEVER_CONNECTED.has(err?.cause?.code || err?.code);
}

/**
 * Check an approval and reserve the estimate. Call `send()` just before the paid request, then
 * `confirm()`, `ambiguous(err)` or `release()`. An estimate that is never settled stays reserved,
 * which refuses a second run.
 *
 * @param {object} options
 * @param {Map<string, object>} options.estimates
 * @param {string} options.estimateId
 * @param {boolean} options.confirmSpend must be exactly `true`
 * @param {(code: string, message: string) => Error} options.createError the provider's error type
 * @param {(record: object) => boolean} [options.accepts] rejects records of another kind
 * @param {number|null} [options.ttlMs]
 * @param {Record<string, string>} [options.codes] provider-specific error code per default code
 * @param {Record<string, string>} [options.messages]
 */
export function claimSpend({
  estimates,
  estimateId,
  confirmSpend,
  createError,
  accepts = null,
  ttlMs = null,
  codes = {},
  messages = {},
}) {
  const fail = (kind) => createError(codes[kind] || kind, messages[kind] || MESSAGES[kind]);

  if (confirmSpend !== true) throw fail('APPROVAL_REQUIRED');
  const record = estimates.get(estimateId);
  if (!record || (accepts && !accepts(record))) throw fail('ESTIMATE_NOT_FOUND');
  if (ttlMs != null && Date.now() - record.createdAt > ttlMs) {
    estimates.delete(estimateId);
    throw fail('ESTIMATE_EXPIRED');
  }
  if (record.reservation === 'reserved') throw fail('SPEND_RESERVED');
  if (record.reservation === 'ambiguous') throw fail('SPEND_AMBIGUOUS');
  if (record.spent) throw fail('ALREADY_SPENT');
  record.reservation = 'reserved';

  const release = () => {
    record.spent = false;
    record.reservation = null;
  };

  return {
    record,
    /** Nothing was sent: the approval can be used again. */
    release,
    /** Run a check that happens before anything is sent; a failure releases the approval. */
    async preflight(check) {
      try {
        return await check();
      } catch (err) {
        release();
        throw err;
      }
    },
    /** The paid request is going out now. */
    send() {
      record.spent = true;
    },
    /** The provider answered; this approval is used up. */
    confirm() {
      record.spent = true;
      record.reservation = 'confirmed';
    },
    /** Failed after sending: it may have been charged, so it is never run again. */
    ambiguous(err) {
      record.spent = true;
      record.reservation = 'ambiguous';
      record.lastError = err
        ? { code: err.code || 'UNKNOWN', message: String(err.message || err), at: Date.now() }
        : null;
    },
  };
}
