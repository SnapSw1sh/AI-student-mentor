import { useEffect, useMemo, useRef, useState } from 'react';
import { useNotify } from '../../../shared/notifications/useNotify';
import { importPlanner } from '../api/importPlanner';
import { plannerApi, plannerStorage } from '../api/plannerApi';
import { TAG_PALETTE, UNTAGGED_COLOR, toneFromColor } from '../lib/color';
import { diffInDays, formatNoteDates } from '../lib/dates';
import { PlannerContext } from './PlannerContext';

const replace = (list, item) => list.map((old) => old.id === item.id ? item : old);

// Одни заметки и теги на все виджеты: календарь недели, месяц и дедлайны должны видеть одно и
// то же. Провайдер живёт в AppLayout, а не на странице: «Отменить» в уведомлении о переносе
// можно нажать уже на другой странице, и оно должно менять тот же список. Родитель пересоздаёт
// провайдер при смене пользователя (key), так что заметки одного не попадут к другому.
export function PlannerProvider({ userId, children }) {
  const notify = useNotify();
  const [data, setData] = useState({ notes: [], tags: [] });
  const [status, setStatus] = useState(userId ? 'loading' : 'idle');
  const [attempt, setAttempt] = useState(0);
  const connection = useRef(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    connection.current = { signal, ready: false, queue: Promise.resolve(), data: null };

    async function load() {
      try {
        const alreadyImported = plannerStorage.readImport(userId)?.done;
        const [notes, tags] = await Promise.all([
          plannerApi.loadNotes({ signal }), plannerApi.loadTags({ signal }),
        ]);
        const current = { notes, tags };
        let status = 'ready';
        try {
          if (!alreadyImported) await importPlanner(userId, signal, current);
        } catch (error) {
          if (signal.aborted) return;
          status = 'import-error';
          notify.error('Не удалось перенести все записи из браузера', error);
        }
        if (signal.aborted) return;
        connection.current.data = current;
        connection.current.ready = true;
        setData(current);
        setStatus(status);
      } catch (error) {
        if (signal.aborted) return;
        setStatus('error');
        notify.error('Не удалось загрузить календарь', error);
      }
    }

    void load();
    return () => controller.abort();
  }, [userId, notify, attempt]);

  const value = useMemo(() => {
    const send = (request, message) => {
      const current = connection.current;
      if (!current?.ready) return Promise.resolve(null);
      const { signal } = current;
      const result = current.queue.then(async () => {
        if (signal.aborted) return null;
        try {
          const [next, response] = await request(current.data, { signal });
          if (signal.aborted) return null;
          current.data = next;
          setData(next);
          return response;
        } catch (error) {
          if (!signal.aborted) notify.error(message, error);
          return null;
        }
      });
      current.queue = result;
      return result;
    };

    const update = (id, fields) => send(async (previous, options) => {
      const note = await plannerApi.updateNote(id, fields, options);
      return [{ ...previous, notes: replace(previous.notes, note) }, note];
    }, 'Не удалось сохранить заметку');

    // Перенос легко сделать случайно, поэтому после него — уведомление с «Отменить».
    const move = async (note, dates) => {
      const change = await send(async (previous, options) => {
        const current = previous.notes.find((item) => item.id === note.id);
        if (!current || (current.start === dates.start && current.end === dates.end)) return [previous, null];
        const updated = await plannerApi.updateNote(note.id, dates, options);
        return [{ ...previous, notes: replace(previous.notes, updated) }, { current, updated }];
      }, 'Не удалось перенести заметку');
      if (!change) return;
      const { current, updated } = change;
      const before = { start: current.start, end: current.end };
      const resized = diffInDays(updated.start, updated.end) !== diffInDays(before.start, before.end);
      notify.info(
        resized ? 'Даты заметки изменены' : 'Заметка перенесена',
        `${updated.title}: ${formatNoteDates(updated.start, updated.end)}`,
        { key: 'planner-move', action: { label: 'Отменить', onClick: () => update(note.id, before) } },
      );
    };

    const { notes, tags } = data;
    const tagsById = new Map(tags.map((t) => [t.id, t]));
    const noteTags = (note) => (note.tagIds ?? []).map((id) => tagsById.get(id)).filter(Boolean);

    return {
      notes,
      tags,
      status,
      ready: status === 'ready' || status === 'import-error',
      retry: async () => {
        const current = connection.current;
        if (!current) return;
        current.ready = false;
        setStatus('loading');
        await current.queue;
        setAttempt((value) => value + 1);
      },
      create: (fields) => send(async (previous, options) => {
        const note = await plannerApi.createNote(fields, options);
        return [{ ...previous, notes: [...previous.notes, note] }, note];
      }, 'Не удалось создать заметку'),
      update,
      remove: (id) => send(async (previous, options) => {
        await plannerApi.deleteNote(id, options);
        return [{ ...previous, notes: previous.notes.filter((n) => n.id !== id) }, true];
      }, 'Не удалось удалить заметку'),
      move,
      noteTags,
      // Цвет заметки — цвет её первого тега: порядок тегов в заметке задаёт их приоритет.
      noteTone: (note) => toneFromColor(noteTags(note)[0]?.color ?? note.color ?? UNTAGGED_COLOR),
      createTag: (name) => send(async (previous, options) => {
        const color = TAG_PALETTE[previous.tags.length % TAG_PALETTE.length];
        const tag = await plannerApi.createTag({ name, color }, options);
        return [{ ...previous, tags: [...previous.tags, tag] }, tag];
      }, 'Не удалось создать тег'),
      updateTag: (id, fields) => send(async (previous, options) => {
        const tag = await plannerApi.updateTag(id, fields, options);
        return [{ ...previous, tags: replace(previous.tags, tag) }, tag];
      }, 'Не удалось сохранить тег'),
      deleteTag: (id) => send(async (previous, options) => {
        await plannerApi.deleteTag(id, options);
        const tags = previous.tags.filter((tag) => tag.id !== id);
        const notes = previous.notes.map((note) => note.tagIds.includes(id)
          ? { ...note, tagIds: note.tagIds.filter((tagId) => tagId !== id) }
          : note);
        return [{ notes, tags }, true];
      }, 'Не удалось удалить тег'),
    };
  }, [data, status, notify]);

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}
