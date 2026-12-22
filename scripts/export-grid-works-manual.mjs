#!/usr/bin/env node
/**
 * Build reference/Grid-Works-Editor-Manual.pdf from docs/manual/*.md + images/.
 * Source of truth remains the Markdown and PNGs. See docs/manual/INDEX.md.
 *
 * Usage (repo root):
 *   node scripts/export-grid-works-manual.mjs
 *   npm run manual:pdf
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const manualDir = path.join(root, 'docs', 'manual');
const outPdf = path.join(root, 'reference', 'Grid-Works-Editor-Manual.pdf');
const parts = [
  'INDEX.md',
  '01-user-guide.md',
  '02-screenshots.md',
  '03-consistency-audit.md',
];

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.EDGE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome or Edge not found. Set CHROME_PATH or EDGE_PATH.');
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Minimal Markdown → HTML for the living manual (headings, lists, tables, figures, code, links, bold). */
function mdToHtml(md, baseDir) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let inCode = false;
  let inUl = false;
  let inOl = false;
  let inTable = false;
  let inFigure = false;

  const closeLists = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };
  const closeTable = () => {
    if (inTable) { out.push('</tbody></table>'); inTable = false; }
  };

  const inline = (text) => {
    let t = escapeHtml(text);
    t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
      const abs = path.resolve(baseDir, src);
      const fileUrl = 'file:///' + abs.replace(/\\/g, '/');
      return `<img src="${fileUrl}" alt="${alt}" />`;
    });
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
      if (href.startsWith('http') || href.startsWith('#')) {
        return `<a href="${escapeHtml(href)}">${label}</a>`;
      }
      return `<span class="xref">${label}</span>`;
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
    return t;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('```')) {
      closeLists();
      closeTable();
      if (!inCode) {
        inCode = true;
        out.push('<pre><code>');
      } else {
        inCode = false;
        out.push('</code></pre>');
      }
      i += 1;
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(line) + '\n');
      i += 1;
      continue;
    }

    if (line.trim() === '<figure>') {
      closeLists();
      closeTable();
      inFigure = true;
      out.push('<figure class="shot">');
      i += 1;
      continue;
    }
    if (line.trim() === '</figure>') {
      inFigure = false;
      out.push('</figure>');
      i += 1;
      continue;
    }
    if (line.trim().startsWith('<figcaption>')) {
      out.push(line.trim());
      i += 1;
      continue;
    }

    if (/^\|.+\|$/.test(line.trim())) {
      closeLists();
      const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
      const isSep = cells.every((c) => /^:?-+:?$/.test(c));
      if (!inTable) {
        inTable = true;
        out.push('<table><thead><tr>');
        for (const c of cells) out.push(`<th>${inline(c)}</th>`);
        out.push('</tr></thead><tbody>');
        i += 1;
        continue;
      }
      if (isSep) {
        i += 1;
        continue;
      }
      out.push('<tr>');
      for (const c of cells) out.push(`<td>${inline(c)}</td>`);
      out.push('</tr>');
      i += 1;
      continue;
    }
    if (inTable) closeTable();

    if (/^#{1,3}\s/.test(line)) {
      closeLists();
      const level = line.match(/^#+/)[0].length;
      const text = line.replace(/^#+\s+/, '');
      out.push(`<h${level}>${inline(text)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      closeTable();
      if (!inUl) { closeLists(); inUl = true; out.push('<ul>'); }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
      i += 1;
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      closeTable();
      if (!inOl) { closeLists(); inOl = true; out.push('<ol>'); }
      out.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`);
      i += 1;
      continue;
    }

    if (line.trim() === '') {
      closeLists();
      if (!inFigure) out.push('');
      i += 1;
      continue;
    }

    closeLists();
    if (line.trim().startsWith('![') || inFigure) {
      out.push(`<p>${inline(line)}</p>`);
    } else {
      out.push(`<p>${inline(line)}</p>`);
    }
    i += 1;
  }
  closeLists();
  closeTable();
  return out.join('\n');
}

function buildHtml() {
  const sections = parts.map((name) => {
    const file = path.join(manualDir, name);
    const md = fs.readFileSync(file, 'utf8');
    return `<section class="part">\n${mdToHtml(md, manualDir)}\n</section>`;
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Grid Works Editor Manual</title>
<style>
  @page {
    size: Letter;
    margin: 0.65in 0.7in 0.7in 0.7in;
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", system-ui, sans-serif;
    font-size: 10.5pt;
    line-height: 1.4;
    color: #111;
  }
  h1 { font-size: 18pt; margin: 0 0 10pt; page-break-after: avoid; }
  h2 { font-size: 14pt; margin: 16pt 0 8pt; page-break-after: avoid; }
  h3 { font-size: 12pt; margin: 12pt 0 6pt; page-break-after: avoid; }
  p { margin: 0 0 8pt; }
  ul, ol { margin: 0 0 10pt; padding-left: 1.2em; }
  li { margin: 0 0 3pt; }
  code, pre {
    font-family: Consolas, "Courier New", monospace;
    font-size: 9pt;
  }
  pre {
    background: #f4f4f6;
    border: 1px solid #ddd;
    padding: 8pt;
    overflow-x: auto;
    white-space: pre-wrap;
    page-break-inside: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9pt;
    margin: 0 0 12pt;
    page-break-inside: auto;
  }
  th, td {
    border: 1px solid #bbb;
    padding: 4pt 5pt;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  th { background: #eee; text-align: left; }
  tr { page-break-inside: avoid; }
  figure.shot {
    margin: 8pt 0 12pt;
    page-break-inside: avoid;
    break-inside: avoid-page;
    display: block;
  }
  figure.shot img {
    display: block;
    max-width: 100%;
    max-height: 6.2in;
    width: auto;
    height: auto;
    object-fit: contain;
    border: 1px solid #ccc;
  }
  figcaption {
    font-size: 9pt;
    color: #333;
    margin-top: 4pt;
    page-break-before: avoid;
    break-before: avoid-page;
  }
  .part { page-break-before: always; }
  .part:first-of-type { page-break-before: auto; }
  .xref { color: #333; text-decoration: underline dotted; }
  a { color: #0645ad; }
</style>
</head>
<body>
${sections.join('\n')}
</body>
</html>`;
}

function main() {
  fs.mkdirSync(path.dirname(outPdf), { recursive: true });
  for (const name of parts) {
    const p = path.join(manualDir, name);
    if (!fs.existsSync(p)) throw new Error(`Missing manual part: ${p}`);
  }

  const html = buildHtml();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grid-works-manual-'));
  const htmlPath = path.join(tmpDir, 'manual.html');
  fs.writeFileSync(htmlPath, html, 'utf8');

  const browser = findBrowser();
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-pdf-header-footer',
    `--print-to-pdf=${outPdf}`,
    '--print-to-pdf-no-header',
    fileUrl,
  ];
  const result = spawnSync(browser, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || 'print failed');
    process.exit(result.status || 1);
  }
  if (!fs.existsSync(outPdf)) {
    throw new Error(`PDF was not written: ${outPdf}`);
  }
  const st = fs.statSync(outPdf);
  console.log(`Wrote ${outPdf} (${st.size} bytes)`);
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

main();
