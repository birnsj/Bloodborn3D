import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { MATCH_PICTURE } from '../openart/openArtRerender.js';
import { PAID_UPSCALE_SIZES, UPSCALE_SCALES } from './imageUpscale.js';

/**
 * Upscale controls of the Edit Image window: the free local AI upscale (replaces the picture being
 * edited) and the paid OpenArt upscale (only sets up the run; Estimate and Generate… stay in OpenArt).
 * `upscale` is the object returned by `useImageUpscale`.
 */
export function ImageEditUpscaleSection({ ready, busy, ratioLabel, upscale }) {
  const {
    upscaler, recheck, scale, setScale, freeReason, upscaleFree,
    paidSize, setPaidSize, paidAspect, setPaidAspect, aspectOptions, upscalePaid,
  } = upscale;
  const locked = !ready || busy;
  return (
    <Collapsible title="Upscale" storageKey="imageEditor.upscale">
      <div className="bb-ie__group">
        <label className="bb-ie-field">
          <span>Amount</span>
          <select
            value={scale}
            disabled={locked}
            aria-label="Upscale amount"
            onChange={(e) => setScale(Number(e.target.value))}
            {...helpProps('imageEdit.upscaleScale')}
          >
            {UPSCALE_SCALES.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        <button
          type="button"
          className="bb-ie__btn"
          disabled={locked || Boolean(freeReason)}
          title={freeReason || undefined}
          onClick={upscaleFree}
          {...helpProps('imageEdit.upscale', freeReason)}
        >
          Upscale (AI, free)
        </button>
        {upscaler && !upscaler.ok ? (
          <p className="bb-ie__error" role="alert">
            {upscaler.error || 'The local AI upscaler is not available.'}{' '}
            <button type="button" className="bb-ie__btn" onClick={recheck}>Check again</button>
          </p>
        ) : null}

        <label className="bb-ie-field">
          <span>OpenArt</span>
          <select
            value={paidSize}
            disabled={locked}
            aria-label="OpenArt size"
            onChange={(e) => setPaidSize(e.target.value)}
            {...helpProps('imageEdit.upscalePaidSize')}
          >
            {PAID_UPSCALE_SIZES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="bb-ie-field">
          <span>Aspect</span>
          <select
            value={paidAspect}
            disabled={locked}
            aria-label="OpenArt aspect ratio"
            onChange={(e) => setPaidAspect(e.target.value)}
            {...helpProps('imageEdit.upscalePaidAspect')}
          >
            <option value={MATCH_PICTURE}>
              {ratioLabel ? `Match picture (${ratioLabel})` : 'Match picture'}
            </option>
            {aspectOptions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="bb-ie__btn"
          disabled={locked}
          onClick={upscalePaid}
          {...helpProps('imageEdit.upscalePaid')}
        >
          Upscale with OpenArt (paid)…
        </button>
      </div>
    </Collapsible>
  );
}
