/** All option ids checked — the starting state of a type filter. */
export function defaultEnabledTypeIds(options) {
  return new Set((options || []).map((row) => row.id));
}
