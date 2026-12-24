/** Hover help for Local AI Settings + shared AI Authoring controls. */

export const LOCAL_AI_HELP = {
  'settings.localAi.provider': {
    title: 'Default AI provider',
    body: 'OpenAI (cloud) or local Ollama. Shared by Ask and AI Authoring panels.',
  },
  'settings.localAi.model': {
    title: 'Default model',
    body: 'Chat model id for the selected provider. Local models appear after Test connection / Refresh. Switching to Ollama drops a leftover cloud model id (for example gpt-4o-mini) and picks an installed local tag when one is available.',
  },
  'settings.localAi.ollamaUrl': {
    title: 'Ollama base URL',
    body: 'OpenAI-compatible chat root, usually http://127.0.0.1:11434/v1. When Offline, use Download Ollama (Windows installer: ollama.com/download/OllamaSetup.exe).',
  },
  'settings.localAi.pull': {
    title: 'Pull Ollama model',
    body: 'Downloads weights onto this machine after you confirm. Never runs silently.',
  },
  'aiAuthoring.provider': {
    title: 'AI Authoring provider',
    body: 'Which chat backend to use for this Generate / Refine. Remembered globally with the default model.',
  },
  'aiAuthoring.model': {
    title: 'AI Authoring model',
    body: 'Model id for Generate / Refine. For Ollama, pick from the Model dropdown. Suggested tags appear there until installed models are listed. Not a cloud id like gpt-4o-mini. Use Refresh models after the local app is running.',
  },
  'aiAuthoring.refreshModels': {
    title: 'Refresh models',
    body: 'Re-query Ollama for installed models. If status stays Offline, the local app is not running — install/start it from the Download link, then pull a model (e.g. ollama pull llama3.2:3b).',
  },
  'aiAuthoring.connectLocal': {
    title: 'Connect local AI',
    body: 'After Ollama is downloaded, start that local server if it is not running and refresh the model list. Connect does not download a model.',
  },
  'aiAuthoring.asset': {
    title: 'AI Authoring asset',
    body: 'The material or texture this panel can assign. The line under the dropdown shows the prompt words: use this or change texture. Generate applies that asset.',
  },
  'aiAuthoring.prompt': {
    title: 'AI Authoring prompt',
    body: 'Describe the asset or change. Tall, resizable field. Last prompt is remembered per workspace domain.',
  },
  'aiAuthoring.generate': {
    title: 'Generate',
    body: 'Runs the model as soon as you click (no second OK dialog). Local shows $0 / Local. On success the result is applied immediately (Ctrl+Z undoes). If parse fails, the raw reply is shown.',
  },
  'aiAuthoring.refine': {
    title: 'Refine',
    body: 'Same as Generate (click runs immediately), but the prompt refines the current draft, then applies.',
  },
};
