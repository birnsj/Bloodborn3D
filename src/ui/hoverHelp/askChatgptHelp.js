/** Hover-help entries for the Ask ChatGPT float/dock panel. */

export const ASK_CHATGPT_HELP = {
  'askChatgpt.toggle': {
    title: 'Ask ChatGPT…',
    body: 'Opens or closes the floating Ask panel (stays open across all workspaces). Ask uses your OpenAI API key (Edit → Settings) for in-editor replies after an estimate/approve step. Open in browser uses ChatGPT Plus in a tab instead.',
    shortcut: 'Ctrl+Shift+/',
    tips: 'Dock twin is Level Editor only. Thread and draft survive module switches.',
  },
  'askChatgpt.panel': {
    title: 'Ask ChatGPT',
    body: 'Multi-turn chat in the editor. Ask (API) or Open in browser (Plus). Attach screenshots for vision. Midnight chrome.',
  },
  'askChatgpt.prompt': {
    title: 'Ask message',
    body: 'Your next message. Enter sends; Shift+Enter adds a new line. Paste or drop images to attach.',
    shortcut: 'Enter',
  },
  'askChatgpt.attach': {
    title: 'Attach image',
    body: 'Add PNG/JPEG/WebP/GIF (up to 4). Sent with Ask via the vision API, or Copy into the ChatGPT browser tab. Session-only.',
  },
  'askChatgpt.copyImage': {
    title: 'Copy image',
    body: 'Copies this attachment for pasting into the ChatGPT browser tab.',
  },
  'askChatgpt.send': {
    title: 'Ask',
    body: 'Sends the thread plus a live editor snapshot (level, map mode, selection, component tallies) to OpenAI. Uses API credit from your key in Settings.',
  },
  'askChatgpt.meter': {
    title: 'Ask cost meter',
    body: 'Est. is a rough cost for this send. Spent is tracked from OpenAI usage in this browser. Left uses the “Credits loaded” amount from Settings (OpenAI does not give project keys a live balance).',
  },
  'askChatgpt.browser': {
    title: 'Open in browser',
    body: 'Copies the prompt and opens chatgpt.com for ChatGPT Plus — no API key. Use when you prefer the browser app.',
  },
  'askChatgpt.copy': {
    title: 'Copy prompt',
    body: 'Copies the draft message to the clipboard without opening a tab.',
  },
  'askChatgpt.clearThread': {
    title: 'Clear thread',
    body: 'Clears the in-editor conversation history (local only). Tracked answers are kept.',
  },
  'askChatgpt.track': {
    title: 'Track answer',
    body: 'Saves this assistant reply (with your question) to Tracked so it survives Clear thread. Click again to untrack.',
  },
  'askChatgpt.tracked': {
    title: 'Tracked answers',
    body: 'Browse answers you saved with Track. Local only (browser storage), not level JSON.',
  },
  'askChatgpt.untrack': {
    title: 'Untrack',
    body: 'Removes this saved answer from Tracked.',
  },
  'askChatgpt.clearTracked': {
    title: 'Clear tracked',
    body: 'Deletes all tracked Ask answers from this browser.',
  },
  'askChatgpt.dock': {
    title: 'Dock Ask ChatGPT',
    body: 'In the Level Editor, moves Ask into the dock layout and closes the floating window. Other workspaces have no dockview — use the float there.',
  },
  'askChatgpt.float': {
    title: 'Float Ask ChatGPT',
    body: 'Undocks Ask from the Level layout into the floating window (works across all workspaces).',
  },
  'askChatgpt.history': {
    title: 'Recent prompts',
    body: 'Legacy recent-prompt list (browser handoff). Prefer the multi-turn thread for API chat.',
  },
  'askChatgpt.resize': {
    title: 'Resize Ask ChatGPT',
    body: 'Drag the bottom-right corner to resize the floating Ask panel.',
  },
  'panel.askChatgpt': {
    title: 'Ask ChatGPT (dock)',
    body: 'Level-only docked Ask composer. Same thread as the floating panel. Float works in every workspace.',
    tips: 'Window → Show Ask ChatGPT (dock), or Dock from the floating panel while in Level.',
  },
  'settings.openai': {
    title: 'OpenAI API key',
    body: 'Paste a key from platform.openai.com for in-editor Ask. Stored in `.editor-local/openai.json` (gitignored). Never sent to chatgpt.com Plus. Localhost editor only.',
  },
};
