# Grid Works Editor — Living Manual

**Product name:** Grid Works (BloodBound3D repository)  
**Audience:** designers and implementers using the editor  
**Source of truth:** the Markdown files and PNGs under `docs/manual/` (this folder).  
**Published PDF:** [`reference/Grid-Works-Editor-Manual.pdf`](../../reference/Grid-Works-Editor-Manual.pdf)

## Contents

| Part | File | Role |
| --- | --- | --- |
| 1. User guide | [`01-user-guide.md`](./01-user-guide.md) | How to use live workspaces and shared shell |
| 2. Screenshots | [`02-screenshots.md`](./02-screenshots.md) | Captioned figures (images in `images/`) |
| 3. Consistency audit | [`03-consistency-audit.md`](./03-consistency-audit.md) | UI / help / naming consistency tables |

Edit Markdown and images here. Do **not** hand-edit the PDF. After any manual change, regenerate the PDF in the same change.

## PDF export command

From the repository root (Windows PowerShell or any shell with Node):

```bash
node scripts/export-grid-works-manual.mjs
```

Optional npm alias:

```bash
npm run manual:pdf
```

The script builds a temporary HTML book from this index’s parts, then prints it with Chrome/Edge headless to `reference/Grid-Works-Editor-Manual.pdf`. It creates `reference/` if needed.

### Requirements

- Node.js (same as the project)
- Google Chrome or Microsoft Edge installed at a standard path

### After export

1. Open `reference/Grid-Works-Editor-Manual.pdf`.
2. At 100% zoom, check that screenshots are sharp and control labels are readable.
3. Confirm figure captions stay with their images (no orphan caption on the next page).
4. Confirm audit tables fit inside the page margins.

## Maintenance rule

Whenever this living manual is updated (guide text, captions, screenshots, or audit rows), run `node scripts/export-grid-works-manual.mjs` in the **same change** so the PDF stays current.

## Related product docs (not part of the PDF)

Acceptance notes, `TECHNICAL_STATUS.md`, Academy lessons, and hover-help sources remain separate. The living manual is the readable overview; those files stay the engineering record.
