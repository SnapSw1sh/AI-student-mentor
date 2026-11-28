import { isComponentColor } from '../lib/componentColors';

// TODO(backend): хранить выбранные цвета компонентов через API шаблонов (PROBLEMS.md №32, TODO.md «Калькулятор оценок»).
const keyFor = (userId) => `student-mentor:grade-template-colors:${userId}`;

function read(userId) {
  if (!userId) return {};
  try {
    const value = JSON.parse(window.localStorage.getItem(keyFor(userId)) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    // Шаблоны и оценки доступны и с недоступным хранилищем цветов.
    return {};
  }
}

export const gradeTemplateColors = {
  apply(userId, templates) {
    const preferences = read(userId);
    return templates.map((template) => {
      const colors = preferences[template.id];
      if (!colors) return template;
      return {
        ...template,
        components: template.components.map((component) => {
          const color = colors[component.key];
          return isComponentColor(color) ? { ...component, color } : component;
        }),
      };
    });
  },

  save(userId, id, components) {
    if (!userId) return;
    const preferences = read(userId);
    const entries = components
      .filter(({ color }) => isComponentColor(color))
      .map(({ key, color }) => [key.replaceAll('-', '_'), color]);
    if (entries.length) preferences[id] = Object.fromEntries(entries);
    else if (Object.hasOwn(preferences, id)) delete preferences[id];
    else return;
    window.localStorage.setItem(keyFor(userId), JSON.stringify(preferences));
  },
};
