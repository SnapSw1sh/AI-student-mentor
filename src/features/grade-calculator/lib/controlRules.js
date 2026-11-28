export const DEFAULT_CONTROL_THRESHOLD = 4;

export const CONTROL_TYPES = [
  { id: 'none', label: 'Обычный' },
  { id: 'blocking', label: 'Блок' },
  { id: 'semi_blocking', label: 'Полублок' },
];

export function controlType({ controlType, minScore }) {
  if (CONTROL_TYPES.some((type) => type.id === controlType)) return controlType;
  return minScore == null ? 'none' : 'blocking';
}

export const controlThreshold = (component) => component.minScore ?? DEFAULT_CONTROL_THRESHOLD;

export const hasSemiBlocking = (components) =>
  components.some((component) => controlType(component) === 'semi_blocking');
