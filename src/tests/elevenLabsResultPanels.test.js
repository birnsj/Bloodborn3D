import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(HERE, rel), 'utf8');

describe('ElevenLabs Result column panels', () => {
  const results = read('../editor/elevenlabs/ElevenLabsResults.jsx');
  const panel = read('../editor/elevenlabs/ElevenLabsPanel.jsx');
  const css = read('../ui/audioPlayer.css');

  it('groups the result column into Preview, Trim, Transcript & Align and Import panels', () => {
    expect(results).toMatch(/<ElevenLabsPanel title="Preview" wide>/);
    expect(results).toMatch(/<ElevenLabsPanel title="Trim">/);
    expect(results).toMatch(/<ElevenLabsPanel title="Transcript & Align">/);
    expect(results).toMatch(/<ElevenLabsPanel title="Import" wide>/);
    expect(results).toMatch(/className="bb-elevenlabs-panels"/);
  });

  it('keeps every action control and its spend-approval dialog', () => {
    for (const label of ['Set In', 'Set Out', 'Apply Trim', 'Reset Region', 'Transcribe…', 'Align…', 'Import to Sounds']) {
      expect(results).toContain(label);
    }
    expect(results).toMatch(/Approve transcription/);
    expect(results).toMatch(/Approve forced alignment/);
    expect(results).toMatch(/confirmSpend: true/);
    expect(results).toMatch(/kindRoot: 'Project Content\/Sounds'/);
  });

  it('puts no hover help on the panel card itself', () => {
    expect(panel).not.toMatch(/helpProps|tutorialProps/);
  });

  it('lays panels out as a grid where wide cards span the row', () => {
    expect(css).toMatch(/\.bb-elevenlabs-panels\s*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/\.bb-elevenlabs-panel--wide\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
  });
});
