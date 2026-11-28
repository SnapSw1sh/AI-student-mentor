import { httpClient } from '../../../shared/api/httpClient';

export const MAX_NOTE_TAGS = 20;

const keyFor = (kind, userId) => `student-mentor:planner-${kind}:${userId}`;

function read(kind, userId, fallback) {
  if (!userId) return fallback;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(keyFor(kind, userId)) ?? 'null');
    return parsed ?? fallback;
  } catch {
    // Повреждённая запись или запрещённое хранилище: начинаем с пустого календаря.
    return fallback;
  }
}

function write(kind, userId, value) {
  if (!userId) throw new Error('Нет пользователя — заметку некуда сохранить.');
  window.localStorage.setItem(keyFor(kind, userId), JSON.stringify(value));
}

const asArray = (value) => (Array.isArray(value) ? value : []);

const notesUrl = '/api/planner/notes';
const tagsUrl = '/api/planner/tags';

const readNote = ({ tag_ids, ...note }) => ({ ...note, tagIds: tag_ids });
const writeNote = ({ tagIds, ...fields }) =>
  tagIds === undefined ? fields : { ...fields, tag_ids: tagIds };

export const plannerStorage = {
  notes: (userId) => asArray(read('notes', userId, [])),
  tags: (userId) => asArray(read('tags', userId, [])),
  readImport: (userId) => read('import-v1', userId, null),
  saveImport: (userId, progress) => write('import-v1', userId, progress),
};

export const plannerApi = {
  async loadNotes(options) {
    return (await httpClient.get(notesUrl, options)).map(readNote);
  },
  async createNote(fields, options) {
    return readNote(await httpClient.post(notesUrl, writeNote(fields), options));
  },
  async updateNote(id, fields, options) {
    return readNote(await httpClient.patch(`${notesUrl}/${id}`, writeNote(fields), options));
  },
  deleteNote: (id, options) => httpClient.delete(`${notesUrl}/${id}`, options),
  loadTags: (options) => httpClient.get(tagsUrl, options),
  createTag: (fields, options) => httpClient.post(tagsUrl, fields, options),
  updateTag: (id, fields, options) => httpClient.patch(`${tagsUrl}/${id}`, fields, options),
  deleteTag: (id, options) => httpClient.delete(`${tagsUrl}/${id}`, options),
  // Выбор тегов в фильтре «Дедлайнов» — настройка вида, а не данные: при сбое просто не
  // запоминается.
  loadCalendarView: (userId) => (read('calendar-view', userId, 'month') === 'feed' ? 'feed' : 'month'),
  saveCalendarView(userId, view) {
    try {
      write('calendar-view', userId, view);
    } catch {
      // Вид календаря — настройка: не запомнился, значит в следующий раз будет «Месяц».
    }
  },
  loadDeadlineFilter: (userId) => asArray(read('deadline-filter', userId, [])),
  saveDeadlineFilter(userId, tagIds) {
    try {
      write('deadline-filter', userId, tagIds);
    } catch {
      // см. комментарий выше
    }
  },
};
