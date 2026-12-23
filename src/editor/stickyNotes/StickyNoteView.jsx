import { STICKY_NOTE_COLORS } from './stickyNotesModel.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * Shared sticky-note chrome (Level overlay + Canvas board).
 * Parent owns position / size styles; this owns bar, colors, text, resize grip.
 */
export function StickyNoteView({
  color = 'yellow',
  text = '',
  placeholder = 'Reminder…',
  className = '',
  style,
  onTextChange,
  onTextFocus,
  onTextBlur,
  onColorChange,
  onDelete,
  onAdd,
  onDragBarPointerDown,
  onResizePointerDown,
}) {
  const tone = STICKY_NOTE_COLORS.includes(color) ? color : 'yellow';
  return (
    <article
      className={`bb-sticky-note bb-sticky-note--${tone}${className ? ` ${className}` : ''}`}
      style={style}
    >
      <header
        className="bb-sticky-note__bar"
        onPointerDown={onDragBarPointerDown}
      >
        <span className="bb-sticky-note__grip" aria-hidden>⋮⋮</span>
        <div className="bb-sticky-note__swatches" role="group" aria-label="Note color">
          {STICKY_NOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`bb-sticky-note__swatch bb-sticky-note__swatch--${c}${tone === c ? ' is-active' : ''}`}
              title={c}
              aria-label={c}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onColorChange?.(c);
              }}
            />
          ))}
        </div>
        {onAdd ? (
          <button
            type="button"
            className="bb-sticky-note__add"
            title="Add sticky note"
            aria-label="Add sticky note"
            {...helpProps('stickyNotes.add')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAdd();
            }}
          >
            +
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            className="bb-sticky-note__delete"
            title="Delete note"
            aria-label="Delete note"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            ×
          </button>
        ) : null}
      </header>
      <textarea
        className="bb-sticky-note__text"
        value={text}
        placeholder={placeholder}
        rows={4}
        onChange={(e) => onTextChange?.(e.target.value)}
        onFocus={() => onTextFocus?.()}
        onBlur={() => onTextBlur?.()}
        onPointerDown={(e) => e.stopPropagation()}
      />
      {onResizePointerDown ? (
        <div
          className="bb-sticky-note__resize"
          role="separator"
          aria-orientation="both"
          aria-label="Resize note"
          title="Drag to resize"
          onPointerDown={onResizePointerDown}
        />
      ) : null}
    </article>
  );
}
