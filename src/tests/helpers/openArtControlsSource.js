// Source-text tests read the OpenArt controls as text. The component is split across
// OpenArtControls.jsx and the files under editor/openart/controls/, so they read them all.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPENART_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../editor/openart');

/** All OpenArt controls source joined into one string. */
export function readOpenArtControlsSource() {
  const parts = fs.readdirSync(path.join(OPENART_DIR, 'controls')).sort()
    .map((n) => path.join(OPENART_DIR, 'controls', n));
  return [path.join(OPENART_DIR, 'OpenArtControls.jsx'), ...parts]
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n');
}
