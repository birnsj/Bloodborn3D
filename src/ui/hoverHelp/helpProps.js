/**
 * Attach hover-help metadata to a control without changing its behavior.
 * Usage: <button {...helpProps('toolbar.select', isPlay && 'Unavailable during Play mode.')} />
 */
export function helpProps(id, disabledReason = null, meta = null) {
  if (!id) return {};
  const props = {
    'data-bb-help': id,
    // Same stable ids drive tutorial highlight targeting.
    'data-bb-tutorial': id,
  };
  if (disabledReason) {
    props['data-bb-help-disabled'] = String(disabledReason);
  }
  if (meta) {
    props['data-bb-help-meta'] = String(meta);
  }
  return props;
}

/**
 * Tutorial / Academy highlight target without a hover-help card.
 * Use on surfaces that should stay quiet for mouse-over help.
 */
export function tutorialProps(id) {
  if (!id) return {};
  return { 'data-bb-tutorial': id };
}
