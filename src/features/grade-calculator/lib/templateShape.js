import { controlThreshold, controlType } from './controlRules';
import { isComponentColor } from './componentColors';

const DOTS = ['activity', 'labs', 'homework', 'tests'];

export function readGradeTemplate(template, custom = false) {
  return {
    id: template.id,
    name: custom ? template.name : template.subject,
    custom,
    components: template.components.map((component, index) => {
      const { key, label, short_label, weight, is_exam, min_score, control_type, color, items } = component;
      return {
        key,
        label,
        weight,
        shortLabel: short_label,
        isExam: Boolean(is_exam),
        minScore: min_score,
        controlType: controlType({ controlType: control_type, minScore: min_score }),
        dot: is_exam ? 'exam' : DOTS.includes(key) ? key : custom ? DOTS[index] : undefined,
        color: isComponentColor(color) ? color : undefined,
        items: items ? {
          count: items.count,
          aggregate: items.aggregate === 'floor_below_4' ? 'floorBelow4' : items.aggregate,
          names: items.names,
          title: label,
          itemLabel: short_label || 'Оценка',
        } : undefined,
      };
    }),
  };
}

export function writeComponents(components, portable = false) {
  return components.map((component) => {
    const { key, label, shortLabel, weight, isExam, items } = component;
    const type = controlType(component);
    return {
      key: key.replaceAll('-', '_'),
      label,
      short_label: shortLabel ?? null,
      weight,
      is_exam: Boolean(isExam),
      min_score: type === 'none' ? null : controlThreshold(component),
      ...(portable ? { control_type: type } : {}),
      ...(portable && isComponentColor(component.color) ? { color: component.color } : {}),
      items: items ? {
        count: items.count,
        aggregate: items.aggregate === 'floorBelow4' ? 'floor_below_4'
          : items.aggregate === 'floor' ? 'floor' : 'mean',
        names: items.names ?? null,
      } : null,
    };
  });
}
