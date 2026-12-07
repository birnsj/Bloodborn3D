import { useCallback } from 'react';
import {
  isOpenArtCliSubmittableMode,
  isOpenArtVideoMode,
  openArtModeLabel,
} from '../../../providers/openart/openArtModes.js';
import {
  getOpenArtComposedPrompt,
  getOpenArtUiState,
  openArtEstimate,
  openArtGenerate,
} from '../openArtUiStore.js';

/** Estimate and the spend-approved Generate, including the always-re-estimate-after-a-finished-run rule. */
export function useOpenArtSpend({ confirm, notify, setStatus }) {
  const onEstimate = useCallback(async () => {
    try {
      const estimate = await openArtEstimate();
      if (estimate) {
        setStatus(`OpenArt estimate: ${estimate.totalCredits ?? '?'} credits`);
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const onGenerate = useCallback(async () => {
    // After a completed/failed run the prior estimate is spent — always re-estimate
    // before a second Generate so we never hit ALREADY_SPENT on the same estimateId.
    const before = getOpenArtUiState();
    const needsFreshEstimate = !before.estimate
      || before.phase === 'completed'
      || before.phase === 'failed';
    if (needsFreshEstimate) {
      try {
        await openArtEstimate();
      } catch (err) {
        notify(err.message || String(err));
        return;
      }
    }
    const latest = getOpenArtUiState();
    if (!isOpenArtCliSubmittableMode(latest.mode) || latest.estimate?.cliSubmittable === false) {
      notify(`OpenArt CLI cannot submit “${openArtModeLabel(latest.mode)}” yet — Estimate only`);
      return;
    }
    const credits = latest.estimate?.totalCredits;
    const finalPrompt = getOpenArtComposedPrompt() || '(empty prompt)';
    const mediaWord = isOpenArtVideoMode(latest.mode) ? 'video' : 'image';
    const ok = await confirm(
      `Spend ${credits ?? '?'} OpenArt credits to generate this ${mediaWord}?\n\n`
      + `Mode: ${openArtModeLabel(latest.mode)}\n`
      + `Final submitted prompt:\n${finalPrompt}\n\n`
      + 'This cannot be undone and will not auto-retry.',
      {
        title: 'Approve OpenArt spend',
        confirmLabel: `Spend ${credits ?? '?'} credits`,
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      setStatus('OpenArt generation cancelled');
      return;
    }
    try {
      setStatus('OpenArt generation submitted…');
      await openArtGenerate({ confirmSpend: true });
      setStatus('OpenArt generation complete');
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, notify, setStatus]);

  return {
    onEstimate,
    onGenerate,
  };
}
