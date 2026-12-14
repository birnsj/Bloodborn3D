/** Hover-help entries for the Ask ChatGPT float/dock panel + Local AI / AI Authoring. */

import { LOCAL_AI_HELP } from './localAiHelp.js';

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
    body: 'Type a question. Enter sends Ask when focused in the composer. Shift+Enter for a new line.',
  },
  'askChatgpt.attach': {
    title: 'Attach image',
    body: 'Attach screenshots for vision (Ask API). Paste or drop also works.',
  },
  'askChatgpt.copyImage': {
    title: 'Copy image',
    body: 'Copy an attached image to the clipboard for pasting into the ChatGPT browser tab.',
  },
  'askChatgpt.send': {
    title: 'Ask (API)',
    body: 'Estimates tokens/cost then sends with confirmSpend. Uses Settings → Local AI / OpenAI provider.',
  },
  'askChatgpt.meter': {
    title: 'Ask cost meter',
    body: 'Live estimate for the draft. Local providers show $0 / Local. Credits loaded are set in Settings.',
  },
  'askChatgpt.browser': {
    title: 'Open in browser',
    body: 'Copies the prompt and opens chatgpt.com. Does not use the API key.',
  },
  'askChatgpt.copy': {
    title: 'Copy prompt',
    body: 'Copy the draft prompt to the clipboard without opening a tab.',
  },
  'askChatgpt.clearThread': {
    title: 'Clear thread',
    body: 'Clears the in-editor Ask conversation for this browser.',
  },
  'askChatgpt.track': {
    title: 'Track answer',
    body: 'Save a useful reply with its question for later review.',
  },
  'askChatgpt.tracked': {
    title: 'Tracked answers',
    body: 'Browse answers you marked. Cleared separately from the thread.',
  },
  'askChatgpt.untrack': {
    title: 'Untrack',
    body: 'Remove one tracked Q&A pair.',
  },
  'askChatgpt.clearTracked': {
    title: 'Clear tracked',
    body: 'Remove all tracked Ask answers.',
  },
  'askChatgpt.dock': {
    title: 'Dock Ask',
    body: 'Dock the Ask composer in the Level Editor layout.',
  },
  'askChatgpt.float': {
    title: 'Float Ask',
    body: 'Float the Ask composer so it stays available across workspaces.',
  },
  'askChatgpt.history': {
    title: 'Ask history',
    body: 'Thread messages for this browser session.',
  },
  'askChatgpt.resize': {
    title: 'Resize Ask',
    body: 'Drag the float edge to resize the Ask panel.',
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
  ...LOCAL_AI_HELP,
};
