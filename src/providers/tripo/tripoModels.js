/** Model ids the Tripo controls offer. Aliases match `tripo models`. */

export const TRIPO_MODELS = [
  { id: 'P2', label: 'P2 (default)' },
  { id: 'H3.1', label: 'H3.1' },
  { id: 'P1', label: 'P1' },
  { id: 'H3.0', label: 'H3.0' },
];

export const DEFAULT_TRIPO_MODEL = 'P2';

export function tripoModelId(id) {
  const found = TRIPO_MODELS.find((model) => model.id === id);
  return found ? found.id : DEFAULT_TRIPO_MODEL;
}
