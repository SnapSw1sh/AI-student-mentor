import { controlThreshold, controlType } from './controlRules';

export const MAX_GRADE = 10;

// Округление арифметическое (0.5 — вверх), без правил конкретных ПУД — см. TODO.md.
// Поправка 1e-9 нужна из-за двоичной дроби: 0.1 * 8 + ... даёт 7.4999999 вместо 7.5.
const EPSILON = 1e-9;

const GRADE_INPUT = /^(10([.,]0{0,2})?|\d([.,]\d{0,2})?)?$/;
const WEIGHT_INPUT = /^(0?([.,]\d{0,3})?|0|1([.,]0{0,3})?)$/;
const TARGET_INPUT = /^(10|[1-9])?$/;

export const isGradeInput = (text) => GRADE_INPUT.test(text);
export const isWeightInput = (text) => WEIGHT_INPUT.test(text);
export const isTargetInput = (text) => TARGET_INPUT.test(text);

const parseDecimal = (text) => {
  if (text == null) return null;
  const normalized = String(text).replace(',', '.');
  if (normalized === '' || normalized === '.') return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
};

export const parseGrade = parseDecimal;
export const parseWeight = parseDecimal;
export const parseTarget = parseDecimal;

export const roundHalfUp = (value) => Math.floor(value + 0.5 + EPSILON);

export const formatGrade = (value) => (Math.round(value * 10) / 10).toFixed(1);

// Для итоговой оценки одного знака мало: 6.45 показалось бы как 6.5, а округлилось бы до 6.
export const formatPreciseGrade = (value) => String(Math.round(value * 100) / 100);

export const formatWeight = (value) => String(Math.round(value * 1000) / 1000);

export function gradeLevel(value) {
  const rounded = roundHalfUp(value);
  if (rounded >= 8) return 'excellent';
  if (rounded >= 6) return 'good';
  if (rounded >= 4) return 'fair';
  return 'poor';
}

// Как несколько оценок компонента (ЛР, ДЗ, тесты) сворачиваются в одну. Округление вниз
// применяется к среднему, а не к каждой оценке.
export const AGGREGATES = [
  { id: 'mean', label: 'Среднее арифметическое' },
  { id: 'floor', label: 'Среднее с округлением вниз' },
  { id: 'floorBelow4', label: 'От 4 — среднее, ниже 4 — округление вниз' },
];

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

// Неизвестный способ (например, из шаблона, сохранённого старой версией) считается средним.
function aggregate(values, mode) {
  const avg = mean(values);
  if (mode === 'floor') return Math.floor(avg);
  if (mode === 'floorBelow4') return avg >= 4 ? avg : Math.floor(avg);
  return avg;
}

function scoreWithControl(component, rawValue, complete) {
  const type = controlType(component);
  const threshold = controlThreshold(component);
  const value = rawValue ?? 0;
  if (type === 'blocking') {
    if (!complete) return { value, rawValue, controlState: 'waiting' };
    if (value + EPSILON < threshold) return { value, rawValue, controlState: 'blocked' };
  } else if (type === 'semi_blocking' && rawValue !== null && value + EPSILON < threshold) {
    return { value: 0, rawValue, controlState: 'zeroed' };
  }
  return { value, rawValue };
}

export function componentScore(component, raw) {
  if (!component.items) {
    const value = parseGrade(raw);
    return scoreWithControl(component, value, value !== null);
  }

  const total = component.items.count;
  const values = Array.from({ length: total }, (_, i) => parseGrade(raw?.[i]));
  const filled = values.filter((value) => value !== null).length;
  const rawValue = filled ? aggregate(values.map((value) => value ?? 0), component.items.aggregate) : null;
  return {
    ...scoreWithControl(component, rawValue, filled === total),
    filled,
    total,
  };
}

export function weightsSum(weights) {
  return Object.values(weights).reduce((sum, w) => sum + (w ?? 0), 0);
}

export function areWeightsValid(weights) {
  const values = Object.values(weights);
  return values.every((w) => w !== null && w >= 0 && w <= 1) && Math.abs(weightsSum(weights) - 1) < 0.0005;
}

// Два режима карточки результата:
// Накоп делит вклад на суммарный вес всех компонентов без экзамена.
// Итог складывает вклады без пересчёта весов.
export function calculate({ components, weights, scores, target }) {
  const rows = components.map((c) => ({
    ...c,
    weight: weights[c.key] ?? 0,
    ...componentScore(c, scores[c.key]),
  }));
  const exam = rows.find((r) => r.isExam);
  const regular = rows.filter((r) => !r.isExam);
  const regularWeight = regular.reduce((sum, r) => sum + r.weight, 0);
  const blocked = rows.filter((r) => r.controlState === 'blocked');
  const waitingRegular = regular.some((r) => r.controlState === 'waiting');
  const examIncluded = exam?.rawValue != null && exam.controlState !== 'waiting';
  const earned = regular.reduce((sum, r) => sum + r.weight * r.value, 0);
  const average = regularWeight > 0 ? earned / regularWeight : null;
  const total = blocked.length ? null : earned + (exam ? exam.weight * exam.value : 0);

  return {
    status: 'ok',
    average,
    averageLevel: average === null ? null : gradeLevel(average),
    total,
    totalLevel: total === null ? null : gradeLevel(total),
    examIncluded,
    examPending: exam?.controlState === 'waiting' && exam.rawValue !== null,
    maxEarned: regularWeight * MAX_GRADE,
    outlook: blocked.length
      ? { type: 'blocked', elements: blocked }
      : examOutlook({ exam, examIncluded, earned, total, waitingRegular, target }),
  };
}

function examOutlook({ exam, examIncluded, earned, total, waitingRegular, target }) {
  const type = exam ? controlType(exam) : 'none';
  const threshold = exam ? controlThreshold(exam) : 0;
  if (waitingRegular) return { type: 'waiting-control' };
  if (!exam || examIncluded) return { type: 'final', value: total, rounded: roundHalfUp(total) };
  if (target == null) return { type: 'noTarget' };

  // Оценка «target» — это итог не ниже target − 0.5 (после арифметического округления).
  const remaining = target - 0.5 - earned;
  if (remaining <= EPSILON && type !== 'blocking') return { type: 'guaranteed' };
  const required = remaining <= EPSILON ? 0 : exam.weight > 0 ? remaining / exam.weight : Infinity;
  const need = Math.max(required, type === 'none' ? 0 : threshold);
  if (need > MAX_GRADE + EPSILON) {
    return { type: 'unreachable', best: roundHalfUp(earned + exam.weight * MAX_GRADE) };
  }
  return { type: 'need', value: Math.ceil(need * 10 - EPSILON) / 10 };
}
