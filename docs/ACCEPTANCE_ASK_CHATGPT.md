# Acceptance — Ask ChatGPT panel

Editor Ask window: in-editor replies via OpenAI API (estimate → approve), plus optional ChatGPT Plus browser handoff. No Plus session scraping; no iframe.

## Behaviour

- **Window → Ask ChatGPT…** / **Ctrl+Shift+/** toggles a floating Midnight panel mounted on the editor shell — stays live across all workspaces (Level, Materials, AI Assets, Characters, …). Hidden in Play.
- Multi-turn thread in the panel. **Ask** calls OpenAI (`gpt-4o-mini`, vision for attachments) through localhost `/api/openai` with a compact **project context** snapshot (level file, map mode, actor counts, selection details) and no per-message spend dialog (**designer decision, confirmed 2026-11-29: keep auto-approve**; each Ask still runs the estimate step and adds to the running spend total). Key from **Edit → Settings → OpenAI**, file `.editor-local/openai.json` (gitignored).
- **Open in browser** copies the prompt and opens chatgpt.com (Plus) — no API key required.
- Attach / paste / drop images (session-only). Level **dock** twin shares the same composer/thread; dock visibility is Level-only.
- **Track** on an assistant reply saves Q+A into **Tracked** (localStorage); survives **Clear** thread. Untrack / Clear tracked from that tab.
- Prompt draft + text thread in localStorage; no ChatGPT passwords/cookies; API key never returned in full after save.

## Verify

- Automated: `askChatgpt.test.js`, `askChatgptTracked.test.js`, `openaiAsk.test.js`, `askProjectContext.test.js`; hoverHelp `askChatgpt.*` / `settings.openai`.
- Manual: Settings → save key → Ask → reply → Track → Tracked tab shows it → Clear thread keeps tracked → Untrack.
