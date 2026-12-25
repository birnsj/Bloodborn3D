# Acceptance — AI provider start connect and Help → AI Usage

**Date:** 2026-12-24

## What it does

- On editor start, Grid Works checks stored logins for OpenArt, Meshy, Tripo, Tripo Studio, ElevenLabs, OpenAI, and Local AI. That is the same status check each provider panel already runs when opened.
- Start does **not** open browser or device Log in, does **not** pull Ollama models, and does **not** spend.
- **Help → AI Usage…** lists each provider: connected or not, remaining credits when status already has the number, and the official usage or billing page.

## Manual check

1. Start the editor (`npm run dev`). Confirm no provider Log in browser window opens by itself.
2. Open **Help → AI Usage…**. Rows for OpenArt, Meshy, Tripo, Tripo Studio, ElevenLabs, OpenAI, and Local AI appear.
3. Where a provider is signed in and reports a balance, the row shows that number. Tripo Studio, OpenAI token usage, and any provider without a live ledger show the official site link.
4. **Refresh** re-reads status. It does not start Log in and does not spend.
5. Opening an AI Assets provider still connects if start missed it. Log in stays an explicit click on that panel.

## Automated

`aiProviderConnect`, `aiUsageSnapshot`, `aiUsageDialog`.
