import { UserFacingError } from '../../../shared/notifications/describeError';

// TODO(backend): после согласования типа элемента перенести локальные шаблоны и оценки в аккаунт.
// PROBLEMS.md №31, TODO.md «Калькулятор оценок».
const storageKey = (userId) => `student-mentor:grade-browser-templates:${userId}`;

function read(userId) {
  if (!userId) throw new UserFacingError('Войдите, чтобы открыть личные шаблоны.');
  const readValue = window.localStorage.getItem(storageKey(userId));
  if (!readValue) return { templates: [], scores: {} };
  const value = JSON.parse(readValue);
  if (!Array.isArray(value?.templates) || !value.scores || typeof value.scores !== 'object') {
    throw new UserFacingError('Хранилище шаблонов в браузере не удалось прочитать.');
  }
  return value;
}

function write(userId, value) {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(value));
  } catch {
    throw new UserFacingError('В браузере недоступно локальное хранилище.');
  }
}

export const localGradeTemplates = {
  load(userId) {
    return userId ? read(userId).templates : [];
  },

  save(userId, template, existing, initialScores) {
    const data = read(userId);
    const id = existing?.id ?? `local-${crypto.randomUUID()}`;
    const alreadyLocal = data.templates.some((item) => item.id === id);
    if (existing?.local && !alreadyLocal) {
      throw new UserFacingError('Шаблон уже удалён.');
    }
    if (data.templates.some((item) => item.id !== id && item.name.toLowerCase() === template.name.toLowerCase())) {
      throw new UserFacingError('Имя уже занято. Введите другое название.');
    }
    const browserRevision = Boolean(existing && (!existing.local || existing.browserRevision));
    const saved = { ...template, id, custom: true, local: true, browserRevision };
    data.templates = alreadyLocal
      ? data.templates.map((item) => item.id === id ? saved : item)
      : [...data.templates, saved];
    if (initialScores && !alreadyLocal) data.scores[id] = initialScores;
    write(userId, data);
    return saved;
  },

  remove(userId, id) {
    const data = read(userId);
    data.templates = data.templates.filter((item) => item.id !== id);
    delete data.scores[id];
    write(userId, data);
  },

  loadScores(userId, id) {
    return read(userId).scores[id] ?? { scores: {}, target: null };
  },

  saveScores(userId, id, scores) {
    const data = read(userId);
    if (!data.templates.some((item) => item.id === id)) {
      throw new UserFacingError('Шаблон уже удалён.');
    }
    data.scores[id] = scores;
    write(userId, data);
  },
};
