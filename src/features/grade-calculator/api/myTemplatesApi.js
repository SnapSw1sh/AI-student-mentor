import { httpClient } from '../../../shared/api/httpClient';
import { findImportName, runLegacyImport } from '../../../shared/lib/legacyImport';
import { UserFacingError } from '../../../shared/notifications/describeError';
import { MAX_GRADE_ITEMS } from '../lib/customFormula';
import { hasSemiBlocking } from '../lib/controlRules';
import { readGradeTemplate, writeComponents } from '../lib/templateShape';

const keyFor = (userId) => `student-mentor:grade-templates:${userId}`;

const url = '/api/grades/my-templates';
function writeTemplate({ name, components }) {
  if (hasSemiBlocking(components)) {
    throw new UserFacingError('Шаблон с полублоком можно сохранить только в этом браузере.');
  }
  return { name, components: writeComponents(components) };
}

export const myTemplatesApi = {
  async load(options) {
    return (await httpClient.get(url, options)).map((item) => readGradeTemplate(item, true));
  },
  async create(template, options) {
    return readGradeTemplate(await httpClient.post(url, writeTemplate(template), options), true);
  },
  async update(id, template, options) {
    return readGradeTemplate(await httpClient.patch(`${url}/${id}`, writeTemplate(template), options), true);
  },
  remove: (id, options) => httpClient.delete(`${url}/${id}`, options),
};

function readLocalTemplates(userId) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(keyFor(userId)) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Повреждённый или запрещённый localStorage не мешает читать серверные шаблоны.
    return [];
  }
}

export function importMyTemplates(userId, signal, templates) {
  return runLegacyImport(`student-mentor:grade-import:${userId}`, signal, async () => {
    const local = readLocalTemplates(userId);
    if (!local.length) return;
    const progressKey = `${keyFor(userId)}:import-v1`;
    const progress = JSON.parse(window.localStorage.getItem(progressKey) ?? '{}');
    const pending = local.filter((template) => !progress[template.id]);
    if (!pending.length && !Object.values(progress).some((id) => !templates.some((item) => item.id === id))) return;
    templates.splice(0, templates.length, ...await myTemplatesApi.load({ signal }));
    if (!pending.length) return;

    const save = () => window.localStorage.setItem(progressKey, JSON.stringify(progress));
    save();
    let overLimit = false;
    for (const template of pending) {
      if (template.components.some((item) => item.items?.count > MAX_GRADE_ITEMS)) {
        overLimit = true;
        continue;
      }
      const formula = JSON.stringify(writeComponents(template.components));
      const { name, existing } = findImportName(template.name, 60, templates,
        (item) => JSON.stringify(writeComponents(item.components)) === formula);
      const saved = existing ?? await myTemplatesApi.create({ ...template, name }, { signal });
      progress[template.id] = saved.id;
      save();
      if (!existing) templates.push(saved);
    }
    if (overLimit) {
      throw new UserFacingError(`Шаблоны с более чем ${MAX_GRADE_ITEMS} оценками в компоненте остались в браузере.`);
    }
  });
}
