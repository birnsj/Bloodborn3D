// Source-text tests read the Project Art panel as text. The panel is split across
// ProjectArtLibraryPanel.jsx and the files under editor/projectArt/panel/, so they read them all.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ART_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../editor/projectArt');

/** File names relative to editor/projectArt/, panel entry point first. */
export function projectArtPanelFiles() {
  const parts = fs.readdirSync(path.join(PROJECT_ART_DIR, 'panel')).sort().map((n) => `panel/${n}`);
  return ['ProjectArtLibraryPanel.jsx', ...parts];
}

/** All panel source joined into one string. */
export function readProjectArtPanelSource() {
  return projectArtPanelFiles()
    .map((name) => fs.readFileSync(path.join(PROJECT_ART_DIR, name), 'utf8'))
    .join('\n');
}
