/** Diagram ids that Encyclopedia entries may reference via `diagram`. */

export const ENCYCLOPEDIA_DIAGRAM_IDS = Object.freeze([
  'building-set',
  'texture-tile',
  'texel-density',
]);

export function listEncyclopediaDiagramIds() {
  return [...ENCYCLOPEDIA_DIAGRAM_IDS];
}

export function hasEncyclopediaDiagram(id) {
  return ENCYCLOPEDIA_DIAGRAM_IDS.includes(id);
}
