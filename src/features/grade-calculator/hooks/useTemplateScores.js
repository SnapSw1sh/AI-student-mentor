import { useEffect, useRef, useState } from 'react';
import { gradeApi, readScores, writeScores } from '../api/gradeApi';
import { localGradeTemplates } from '../api/localGradeTemplates';

const empty = { scores: {}, target: '' };
const cacheKey = (id, local) => local ? `browser:${id}` : id;

function saveEntry(entry, send, signal, publish, notify) {
  if (entry.task) return;
  entry.task = Promise.resolve().then(async () => {
    try {
      while (entry.pending && !signal.aborted) {
        const body = entry.pending;
        await send(body);
        if (entry.pending === body) entry.pending = null;
      }
      if (!signal.aborted) publish('ready');
    } catch (error) {
      if (signal.aborted) return;
      publish('save-error');
      notify.error('Не удалось сохранить оценки', error);
    } finally {
      entry.task = null;
    }
  });
}

export function useTemplateScores(userId, template, notify) {
  const [entries, setEntries] = useState({});
  const [attempt, setAttempt] = useState(0);
  const session = useRef(null);
  const id = template?.id;
  const components = template?.components;
  const local = template?.local;
  const key = cacheKey(id, local);

  useEffect(() => {
    const controller = new AbortController();
    session.current = { signal: controller.signal, records: new Map() };
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!id) return;
    const { signal, records } = session.current;
    if (records.has(key)) return;
    const entry = { data: empty, status: 'loading', pending: null, task: null };
    records.set(key, entry);
    const load = async () => local
      ? localGradeTemplates.loadScores(userId, id)
      : gradeApi.loadScores(id, { signal });
    load().then(
      (loaded) => {
        if (signal.aborted || records.get(key) !== entry) return;
        entry.data = readScores(loaded, components);
        entry.status = 'ready';
        setEntries((previous) => ({ ...previous, [key]: { data: entry.data, status: 'ready' } }));
      },
      (error) => {
        if (signal.aborted || records.get(key) !== entry) return;
        entry.status = 'load-error';
        setEntries((previous) => ({ ...previous, [key]: { data: empty, status: 'load-error' } }));
        notify.error('Не удалось загрузить оценки', error);
      },
    );
  }, [id, key, components, local, userId, attempt, notify]);

  const publish = (entry, nextStatus) => {
    entry.status = nextStatus;
    setEntries((previous) => ({ ...previous, [key]: { data: entry.data, status: nextStatus } }));
  };

  const schedule = (entry, signal) => {
    publish(entry, 'saving');
    const send = (body) => local
      ? localGradeTemplates.saveScores(userId, id, body)
      : gradeApi.saveScores(id, body, { signal });
    saveEntry(entry, send, signal, (status) => publish(entry, status), notify);
  };

  const update = (change) => {
    const { signal, records } = session.current;
    const entry = records.get(key);
    if (!entry || entry.status === 'loading' || entry.status === 'load-error') return;
    entry.data = change(entry.data);
    entry.pending = writeScores(entry.data, components);
    schedule(entry, signal);
  };

  const retry = () => {
    const { signal, records } = session.current;
    const entry = records.get(key);
    if (entry?.status === 'save-error') schedule(entry, signal);
    if (entry?.status === 'load-error') {
      records.delete(key);
      publish(entry, 'loading');
      setAttempt((previous) => previous + 1);
    }
  };

  const settle = async ({ id, local }) => {
    const { records } = session.current;
    await records.get(cacheKey(id, local))?.task;
  };

  const forget = (id) => {
    const browserKey = cacheKey(id, true);
    session.current.records.delete(id);
    session.current.records.delete(browserKey);
    setEntries((previous) => {
      const remaining = { ...previous };
      delete remaining[id];
      delete remaining[browserKey];
      return remaining;
    });
  };

  return {
    ...(entries[key] ?? { data: empty, status: 'loading' }),
    update,
    retry,
    settle,
    forget,
  };
}
