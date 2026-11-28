import { CONTROL_TYPES } from './controlRules';
import { isComponentColor } from './componentColors';
import { MAX_GRADE_ITEMS } from './customFormula';
import { weightsSum } from './gradeMath';
import { readGradeTemplate, writeComponents } from './templateShape';

const VERSION = 1;
const MAX_BYTES = 2 * 1024 * 1024;
const TOP_LEVEL_KEYS = ['version', 'name', 'components'];
const COMPONENT_KEYS = ['key', 'label', 'short_label', 'weight', 'is_exam', 'min_score', 'control_type', 'items', 'color'];
const ITEM_KEYS = ['count', 'aggregate', 'names'];
const AGGREGATES = ['mean', 'floor', 'floor_below_4'];

const hasOnlyKeys = (value, keys) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every((key) => keys.includes(key));

const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

function validItems(items) {
  return hasOnlyKeys(items, ITEM_KEYS) &&
    Number.isInteger(items.count) && inRange(items.count, 1, MAX_GRADE_ITEMS) &&
    AGGREGATES.includes(items.aggregate) &&
    (items.names == null || (
      Array.isArray(items.names) && items.names.length === items.count && items.names.every((name) => typeof name === 'string')
    ));
}

function validComponent(component) {
  return hasOnlyKeys(component, COMPONENT_KEYS) &&
    typeof component.key === 'string' && /^[a-zA-Z0-9_]+$/.test(component.key) &&
    typeof component.label === 'string' && Boolean(component.label.trim()) &&
    (component.short_label == null || typeof component.short_label === 'string') &&
    inRange(component.weight, 0, 1) &&
    (component.is_exam === undefined || typeof component.is_exam === 'boolean') &&
    (component.min_score == null || inRange(component.min_score, 0, 10)) &&
    (component.control_type === undefined || CONTROL_TYPES.some((type) => type.id === component.control_type)) &&
    (component.control_type !== 'none' || component.min_score == null) &&
    (component.color === undefined || isComponentColor(component.color)) &&
    (component.items == null || validItems(component.items));
}

export async function readTemplateFile(file) {
  if (file.size > MAX_BYTES) throw new Error('Файл должен быть не больше 2 МБ.');
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    throw new Error('Не удалось прочитать файл. Выберите корректный JSON.', { cause: error });
  }
  if (!hasOnlyKeys(data, TOP_LEVEL_KEYS)) throw new Error('Файл не соответствует формату шаблона.');
  if (data.version !== VERSION) throw new Error('Версия файла не поддерживается.');
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 60) {
    throw new Error('В файле должно быть название шаблона длиной от 1 до 60 символов.');
  }
  if (!Array.isArray(data.components) || !data.components.length || !data.components.every(validComponent)) {
    throw new Error('Проверьте названия, коэффициенты и правила компонентов в файле.');
  }
  const keys = data.components.map((component) => component.key);
  if (new Set(keys).size !== keys.length) throw new Error('Идентификаторы компонентов должны быть уникальными.');
  if (data.components.filter((component) => component.is_exam).length > 1) {
    throw new Error('В шаблоне может быть только один экзамен.');
  }
  const sum = weightsSum(data.components.map((component) => component.weight));
  if (Math.abs(sum - 1) > 0.001 + Number.EPSILON) throw new Error('Сумма коэффициентов должна быть равна 1.');
  return readGradeTemplate({
    ...data,
    name: data.name.trim(),
    components: data.components.map((component) => ({ ...component, label: component.label.trim() })),
  }, true);
}

export function downloadTemplate(template) {
  const file = new Blob([JSON.stringify({
    version: VERSION,
    name: template.name,
    components: writeComponents(template.components, true),
  }, null, 2)], { type: 'application/json' });
  if (file.size > MAX_BYTES) throw new Error('Шаблон превышает максимальный размер файла (2 МБ).');
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  const filename = template.name.replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\.+$/, '');
  link.href = url;
  link.download = (filename || 'Шаблон') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
