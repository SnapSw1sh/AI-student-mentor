// Прежние шаблоны и JSON используют имена цветов вместо hex.
const legacyColors = new Map([
  ['red', '#ed5259'],
  ['blue', '#1466ed'],
  ['amber', '#f5a81f'],
  ['purple', '#8554ed'],
  ['green', '#0d9e52'],
  ['gray', '#758096'],
]);

const defaultColors = new Map([
  ['activity', 'red'],
  ['labs', 'blue'],
  ['homework', 'amber'],
  ['tests', 'purple'],
  ['exam', 'green'],
]);

export const isComponentColor = (color) =>
  typeof color === 'string' && (legacyColors.has(color) || /^#[a-f0-9]{6}$/i.test(color));

export const componentColor = ({ color, dot }) =>
  isComponentColor(color) ? color : defaultColors.get(dot) ?? 'gray';

export function componentHexColor(component) {
  const color = componentColor(component);
  return legacyColors.get(color) ?? color.toLowerCase();
}
