# Acceptance — Local AI (Ollama)

## Scope

Multi-provider chat for Ask and AI Authoring: `openai` | `ollama`.
Ollama uses an OpenAI-compatible endpoint. Image generation stays on the existing OpenAI image path only.

## Install (user machine)

| Provider | Official download | Default chat API |
|----------|-------------------|------------------|
| Ollama | https://ollama.com/download/OllamaSetup.exe | `http://127.0.0.1:11434/v1` |

Grid Works never bundles runtimes or model weights. Settings → **Local AI** shows online/offline, base URL override, Test connection, recommended models, and Ollama **Pull** (explicit confirm).

## Spend gate

- Cloud OpenAI Ask: dollar estimate then `confirmSpend` on send (no extra OK dialog beyond Ask’s existing flow).
- **AI Authoring:** clicking **Generate** / **Refine** is the explicit confirm — runs estimate → `confirmSpend: true` with **no** browser `confirm()` popup, then **applies** the validated result (Ctrl+Z undoes). Local shows **$0 / Local** in the status line.
- **Whiteboard Object List:** AI node **Generate** with For = Object List uses the same estimate → `confirmSpend` path (`canvasPromptText`); writes the list onto the card. Linked images use vision on OpenAI or a local Ollama vision model.
- Pull model: requires `confirmPull` / UI confirm dialog.
- Never silent network spend or silent model pull.

## Model prefs

- Shared provider + model in `.editor-local/llm.json` and `localStorage` (`bb.llm.prefs.v1`).
- Switching to Ollama drops a stale cloud model id (e.g. `gpt-4o-mini`) and selects an installed local model when the probe list is non-empty.
- A leftover `lmstudio` provider id in saved prefs maps to Ollama.

## Checks

1. Settings → Local AI with Ollama offline: status Offline; **Download Ollama** links to `https://ollama.com/download/OllamaSetup.exe`; Test connection reports unreachable. AI Authoring Offline shows the same Download link (hidden when Online) and a **Connect** button for Ollama.
2. After Ollama is downloaded, AI Authoring **Connect** starts the local server if it is not running, then shows Online. An empty model list is allowed. Pull only after confirm.
3. AI Authoring → Ollama + a **local** model tag: Generate runs without a native OK dialog; status shows Generating with an **elapsed seconds** counter and `$0 / Local`; on success the result **applies immediately** (Ctrl+Z undoes). A second Generate with the same or a new prompt must run again (status must not stick on `Generating… Ns` after the button re-enables). Parse failures show the raw reply.
4. Ollama must not keep `gpt-4o-mini` as the selected model after switching provider.
5. Local chat never hits `api.openai.com`.
6. OpenAI Ask + sky image paths unchanged when provider is openai. Ask attachments and Image Works Reverse prompt send images to Ollama when the selected local model can see them.
7. Particles **Random generate** hint box is tall/resizable and stays offline (no LLM).

## Prefs

- Server: `.editor-local/llm.json` (gitignored via `.editor-local/*`).
- Browser: `localStorage` keys `bb.llm.prefs.v1`, `bb.aiAuthoring.prompts.v1`.

## Gated workspaces

Dialogue Editor and UI Editor AI Authoring stay undocumented as product UI until those workspaces exist (AGENTS.md).
