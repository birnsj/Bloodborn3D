/** Line Producer hover help. Kept out of helpContent.js (line budget). */
export const LINE_PRODUCER_HELP = {
  'tools.lineProducer': {
    title: 'Line Producer',
    body: 'Review Project Content and Engine Content assets: names, folders, and metadata.',
    tips: 'Apply Changes writes approved display names and folder moves for checked assets. Project Content starts unlocked. Engine Content starts locked. Rules can be saved per project.',
  },
  'lineProducer.scan': {
    title: 'Scan Project',
    body: 'Reads the active project registry and lists eligible Project Content and Engine Content assets.',
  },
  'lineProducer.search': {
    title: 'Search',
    body: 'Filters the review table by name, id, folder, type, or original import name.',
  },
  'lineProducer.typeFilter': {
    title: 'Asset type',
    body: 'Shows one asset type, or every eligible type.',
  },
  'lineProducer.rootFilter': {
    title: 'Content root',
    body: 'Shows Project Content, Engine Content, or both. The two roots stay separate in this list.',
  },
  'lineProducer.rowSize': {
    title: 'Row and preview size',
    body: 'Scales the review-table rows, row previews, and inspector preview. The size is remembered.',
  },
  'lineProducer.lock': {
    title: 'Lock to content root',
    body: 'Keeps this asset in Project Content or Engine Content. Project Content starts unlocked. Engine Content starts locked.',
  },
  'lineProducer.unlockSelected': {
    title: 'Unlock selected',
    body: 'Unlocks the selected assets so they can move between Project Content and Engine Content.',
  },
  'lineProducer.lockSelected': {
    title: 'Lock selected',
    body: 'Locks the selected assets to their current content root.',
  },
  'lineProducer.unlockProject': {
    title: 'Unlock Project Content',
    body: 'Unlocks every eligible Project Content asset, including rows hidden by the current filters.',
  },
  'lineProducer.lockProject': {
    title: 'Lock Project Content',
    body: 'Locks every eligible Project Content asset to Project Content.',
  },
  'lineProducer.unlockEngine': {
    title: 'Unlock Engine Content',
    body: 'Unlocks every eligible Engine Content asset, including rows hidden by the current filters.',
  },
  'lineProducer.lockEngine': {
    title: 'Lock Engine Content',
    body: 'Locks every eligible Engine Content asset to Engine Content.',
  },
  'lineProducer.rules': {
    title: 'Rules',
    body: 'Edit naming, numbering, and folder conventions for this project.',
  },
  'lineProducer.rulesPrefix': {
    title: 'Prefix',
    body: 'Optional text placed before the proposed display name. Existing prefixes are not added again.',
  },
  'lineProducer.rulesFolder': {
    title: 'Destination folder',
    body: 'Choose an existing Project Content or Engine Content folder, or type a new path. Apply creates missing destination folders. A locked asset stays in its current root.',
  },
  'lineProducer.showSelected': {
    title: 'Show Selected',
    body: 'Limits the table to the assets that are currently selected.',
  },
  'lineProducer.clearSelection': {
    title: 'Clear Selection',
    body: 'Unchecks every selected asset, including any hidden by the current filters.',
  },
  'lineProducer.generate': {
    title: 'Generate Proposals',
    body: 'Builds deterministic name and folder proposals from the saved rules and existing asset metadata.',
  },
  'lineProducer.aiScope': {
    title: 'AI suggestion scope',
    body: 'Choose selected assets, Needs Review assets, or every eligible asset. This scope is independent of Generate Proposals.',
  },
  'lineProducer.generateAi': {
    title: 'Generate AI Suggestions',
    body: 'Asks the selected chat model to identify the chosen assets from allowlisted metadata. The type rules still apply, and nothing is renamed until Apply.',
  },
  'lineProducer.visualScope': {
    title: 'Visual identification scope',
    body: 'Choose selected assets, Needs Review assets, or every eligible asset that already has a usable preview.',
  },
  'lineProducer.identifyVisually': {
    title: 'Identify Visually',
    body: 'Asks a vision-capable model to identify the chosen assets from an existing preview and allowlisted metadata. Nothing is renamed until Apply.',
  },
  'lineProducer.cancelAi': {
    title: 'Cancel AI',
    body: 'Stops the current AI request. Suggestions already accepted from earlier batches stay in the review table.',
  },
  'lineProducer.reset': {
    title: 'Reset Proposals',
    body: 'Puts every proposed name and folder back to the current registry values.',
  },
  'lineProducer.apply': {
    title: 'Apply Changes',
    body: 'Applies approved display names and folder moves for the checked assets after a confirmation.',
  },
  'lineProducer.undo': {
    title: 'Undo Last Apply',
    body: 'Restores the names, folders, and paths from the last Line Producer apply when those assets are still unchanged.',
  },
  'lineProducer.findReferences': {
    title: 'Find References',
    body: 'Opens the existing Find References window for the selected asset.',
  },
};
