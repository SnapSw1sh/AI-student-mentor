import { findImportName, runLegacyImport } from '../../../shared/lib/legacyImport';
import { UserFacingError } from '../../../shared/notifications/describeError';
import { MAX_NOTE_TAGS, plannerApi, plannerStorage } from './plannerApi';

const LEGACY_COLORS = {
  blue: '#1466ED',
  pink: '#E52957',
  green: '#1CA857',
  yellow: '#B7791F',
  gray: '#5D5E5E',
};

function matchingNote(note, { title, start, end, description, color, tagIds }) {
  return note.title === title && note.start === start && note.end === end &&
    note.description === description && note.color?.toLowerCase() === color?.toLowerCase() &&
    note.tagIds.join() === tagIds.join();
}

export function importPlanner(userId, signal, data) {
  return runLegacyImport(`student-mentor:planner-import:${userId}`, signal, async () => {
    const localNotes = plannerStorage.notes(userId);
    const localTags = plannerStorage.tags(userId);
    const progress = plannerStorage.readImport(userId) ?? { notes: {}, tags: {}, attempt: null };
    if (!localNotes.length && !localTags.length) return;
    // Учитываем частичный или законченный перенос из другой вкладки.
    [data.notes, data.tags] = await Promise.all([
      plannerApi.loadNotes({ signal }), plannerApi.loadTags({ signal }),
    ]);
    if (progress.done) return;
    const save = () => plannerStorage.saveImport(userId, progress);
    save();

    for (const localTag of localTags) {
      if (progress.tags[localTag.id]) continue;
      const { name, existing } = findImportName(
        localTag.name, 30, data.tags, (tag) => tag.color.toLowerCase() === localTag.color.toLowerCase(),
      );
      const tag = existing ?? await plannerApi.createTag({ name, color: localTag.color }, { signal });
      progress.tags[localTag.id] = tag.id;
      save();
      if (!existing) data.tags.push(tag);
    }

    const serverTags = new Set(data.tags.map((tag) => tag.id));
    let overLimit = false;
    for (const localNote of localNotes) {
      if (progress.notes[localNote.id]) continue;
      const tagIds = (localNote.tagIds ?? []).map((id) => progress.tags[id]).filter((id) => serverTags.has(id));
      const fields = {
        title: localNote.title.trim(),
        start: localNote.start,
        end: localNote.end,
        description: localNote.description?.trim() ?? '',
        color: LEGACY_COLORS[localNote.color] ?? localNote.color ?? null,
        tagIds: [...new Set(tagIds)],
      };
      if (fields.tagIds.length > MAX_NOTE_TAGS) {
        overLimit = true;
        continue;
      }
      let note;
      if (progress.attempt?.localId === localNote.id) {
        // POST мог пройти даже при потере ответа. Ищем только запись, появившуюся после отправки.
        const before = new Set(progress.attempt.serverIds);
        const matches = data.notes.filter((item) => !before.has(item.id) && matchingNote(item, fields));
        if (matches.length > 1) throw new Error('Не удалось однозначно сопоставить перенесённую заметку.');
        [note] = matches;
      }
      if (!note) {
        progress.attempt = { localId: localNote.id, serverIds: data.notes.map((item) => item.id) };
        save();
        note = await plannerApi.createNote(fields, { signal });
        data.notes.push(note);
      }
      progress.notes[localNote.id] = note.id;
      progress.attempt = null;
      save();
    }

    const filter = plannerApi.loadDeadlineFilter(userId);
    if (filter.some((id) => progress.tags[id])) {
      plannerApi.saveDeadlineFilter(userId, filter.map((id) => progress.tags[id] ?? id));
    }
    if (overLimit) {
      throw new UserFacingError(`Заметки с более чем ${MAX_NOTE_TAGS} тегами остались в браузере.`);
    }
    progress.done = true;
    save();
  });
}
