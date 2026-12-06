/**
 * Titled card that groups one job in the ElevenLabs Result column (Preview, Trim,
 * Transcript & Align, Import). Plain chrome: no hover help on the card itself; the controls
 * inside keep their own help.
 *
 * `wide` spans the full row; other panels share a row when the column is wide enough.
 */
export function ElevenLabsPanel({ title, wide = false, children }) {
  return (
    <section
      className={`bb-elevenlabs-panel${wide ? ' bb-elevenlabs-panel--wide' : ''}`}
      aria-label={title}
    >
      <h3 className="bb-elevenlabs-panel__title">{title}</h3>
      <div className="bb-elevenlabs-panel__body">{children}</div>
    </section>
  );
}
