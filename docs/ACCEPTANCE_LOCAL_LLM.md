# Acceptance — Local AI (Ollama + LM Studio)

## Scope

Multi-provider chat for Ask and AI Authoring: `openai` | `ollama` | `lmstudio`.
Local providers use OpenAI-compatible endpoints. Image generation stays on the existing OpenAI image path only.

## Install (user machine)

| Provider | Official download | Default chat API |
|----------|-------------------|------------------|
| Ollama | https://ollama.com/download/OllamaSetup.exe | `http://127.0.0.1:11434/v1` |
| LM Studio | https://lmstudio.ai | `http://127.0.0.1:1234/v1` (Developer server) |

Jedi-T never bundles runtimes or model weights. Settings → **Local AI** shows online/offline, base URL override, Test connection, recommended models, and Ollama **Pull** (explicit confirm).

## Spend gate

- Cloud OpenAI Ask: dollar estimate then `confirmSpend` on send (no extra OK dialog beyond Ask’s existing flow).
- **AI Authoring:** clicking **Generate** / **Refine** is the explicit confirm — runs estimate → `confirmSpend: true` with **no** browser `confirm()` popup, then **applies** the validated result (Ctrl+Z undoes). Local shows **$0 / Local** in the status line.
- **Whiteboard Object List:** AI node **Generate** with For = Object List uses the same estimate → `confirmSpend` path (`canvasPromptText`); writes the list onto the card. Linked images need OpenAI vision (local text-only if a brief is typed).
- Pull model: requires `confirmPull` / UI confirm dialog.
- Never silent network spend or silent model pull.

## Model prefs

- Shared provider + model in `.editor-local/llm.json` and `localStorage` (`bb.llm.prefs.v1`).
- Switching to Ollama / LM Studio drops a stale cloud model id (e.g. `gpt-4o-mini`) and selects an installed local model when the probe list is non-empty.

## Checks

1. Settings → Local AI with both providers offline: status Offline; **Download Ollama** links to `https://ollama.com/download/OllamaSetup.exe`; Test connection reports unreachable. AI Authoring Offline shows the same Download link (hidden when Online).
2. With Ollama running: Online + model list; Pull only after confirm.
3. With LM Studio Developer server: Online + loaded models.
4. AI Authoring → Ollama + a **local** model tag: Generate runs without a native OK dialog; status shows Generating with an **elapsed seconds** counter and `$0 / Local`; on success the result **applies immediately** (Ctrl+Z undoes). A second Generate with the same or a new prompt must run again (status must not stick on `Generating… Ns` after the button re-enables). Parse failures show the raw reply.
5. Ollama must not keep `gpt-4o-mini` as the selected model after switching provider.
6. Local chat never hits `api.openai.com`.
7. OpenAI Ask + sky image paths unchanged when provider is openai.
8. Particles **Random generate** hint box is tall/resizable and stays offline (no LLM).

## Prefs

- Server: `.editor-local/llm.json` (gitignored via `.editor-local/*`).
- Browser: `localStorage` keys `bb.llm.prefs.v1`, `bb.aiAuthoring.prompts.v1`.

## Gated workspaces

Dialogue Editor and UI Editor AI Authoring stay undocumented as product UI until those workspaces exist (AGENTS.md).
