# Acceptance: shared spend gate and job records

Every paid provider goes through `src/dev/spend/spendGate.js`: OpenAI Ask, OpenAI sky images, the chat session
(local and cloud), OpenArt, Meshy (image to 3D, Auto-rig, text to motion), Tripo CLI, Tripo Studio MCP and
ElevenLabs (generate and tools).

## Rules

- A paid run needs `confirmSpend: true` and an estimate.
- **One approval, one paid run.** The gate checks and reserves in one step, so two requests arriving together
  cannot both run.
- The same approval works again only when nothing reached the provider (missing key or CLI, failed sign-in, a
  connection that was never made, a job record that could not be written).
- A failure after sending, such as a timeout or a dropped connection, may have been charged. The approval is closed
  and the next run needs a new estimate. Estimating is free.
- Local models cost nothing, so their estimates stay usable after a failure.
- The editor panels clear the estimate after any failed run, so the next run starts from a new estimate.
- Tripo CLI refuses a reference image other than the one that was estimated (`ESTIMATE_MISMATCH`).

## Job records

Meshy, OpenArt, Tripo CLI, Tripo Studio and ElevenLabs generate write `<staging>/jobs/<id>.json` through
`src/dev/spend/jobRecords.js`. Tripo CLI, Tripo Studio and ElevenLabs write it before the paid call and send
nothing if it cannot be written. Meshy and OpenArt write it once the provider answers with a task id; Meshy also
writes one when a submit fails with an unknown result.

Estimates are held in memory, so a dev server restart drops them and every run needs a new estimate.

## Checks

Automatic (fake providers, no paid calls): `spendGate`, `openaiImage`, `tripoSpend`, `meshyImageTo3d`,
`openArtCli`, `openArtEditorPanel`, `elevenLabsAiAssets`, `openaiAsk`, `llmProviders`.

Not verified: a real paid run with any provider. Do one only when you next intend to spend.
