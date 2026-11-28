import { useEffect, useRef, useState } from 'react';
import { gradeApi } from '../api/gradeApi';
import { gradeTemplateColors } from '../api/gradeTemplateColors';
import { localGradeTemplates } from '../api/localGradeTemplates';
import { importMyTemplates, myTemplatesApi } from '../api/myTemplatesApi';
import { hasSemiBlocking } from '../lib/controlRules';

function mergeTemplates(accountTemplates, browserTemplates) {
  const accountIds = new Set(accountTemplates.map((item) => item.id));
  const browserById = new Map(browserTemplates.map((item) => [item.id, item]));
  return [
    ...accountTemplates.map((item) => browserById.get(item.id) ?? item),
    ...browserTemplates.filter((item) => !accountIds.has(item.id)),
  ];
}

export function useGradeTemplates(userId, programId, course, notify) {
  const [catalog, setCatalog] = useState(null);
  const [personal, setPersonal] = useState({ items: [], status: 'loading' });
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [personalAttempt, setPersonalAttempt] = useState(0);
  const connection = useRef(null);
  const catalogKey = `${course}:${programId ?? ''}:${catalogAttempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    gradeApi.loadSubjects(course, programId, { signal }).then(
      (items) => setCatalog({ key: catalogKey, items, status: 'ready' }),
      (error) => {
        if (signal.aborted) return;
        setCatalog({ key: catalogKey, items: [], status: 'error' });
        notify.error('Не удалось загрузить шаблоны предметов', error);
      },
    );
    return () => controller.abort();
  }, [catalogKey, course, programId, notify]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    connection.current = signal;

    async function load() {
      let local = [];
      try {
        try {
          local = localGradeTemplates.load(userId);
        } catch (error) {
          if (!signal.aborted) notify.error('Не удалось прочитать шаблоны из браузера', error);
        }
        const items = await myTemplatesApi.load({ signal });
        let status = 'ready';
        if (userId) {
          try {
            await importMyTemplates(userId, signal, items);
          } catch (error) {
            if (signal.aborted) return;
            status = 'import-error';
            notify.error('Не удалось перенести все шаблоны из браузера', error);
          }
        }
        if (!signal.aborted) {
          setPersonal({ items: mergeTemplates(gradeTemplateColors.apply(userId, items), local), status });
        }
      } catch (error) {
        if (signal.aborted) return;
        setPersonal({ items: local, status: 'error' });
        notify.error('Не удалось загрузить личные шаблоны', error);
      }
    }

    void load();
    return () => controller.abort();
  }, [notify, personalAttempt, userId]);

  const retryPersonal = () => {
    setPersonal((current) => ({ ...current, status: 'loading' }));
    setPersonalAttempt((attempt) => attempt + 1);
  };

  const save = async (template, existing) => {
    const signal = connection.current;
    signal.throwIfAborted();
    const id = existing?.id;
    const browserOnly = existing?.local || hasSemiBlocking(template.components);
    let saved;
    if (browserOnly) {
      const initialScores = id && !existing.local ? await gradeApi.loadScores(id, { signal }) : undefined;
      signal.throwIfAborted();
      saved = localGradeTemplates.save(userId, template, existing, initialScores);
    } else if (id) {
      saved = await myTemplatesApi.update(id, template, { signal });
    } else {
      saved = await myTemplatesApi.create(template, { signal });
    }
    if (signal.aborted) return null;
    if (!browserOnly) {
      try {
        gradeTemplateColors.save(userId, saved.id, template.components);
      } catch (error) {
        notify.error('Не удалось сохранить цвета в этом браузере', error);
      }
      [saved] = gradeTemplateColors.apply(userId, [saved]);
    }
    setPersonal((current) => ({
      ...current,
      items: id ? current.items.map((item) => item.id === id ? saved : item) : [...current.items, saved],
    }));
    return saved;
  };

  const remove = async ({ id, local, browserRevision }) => {
    const signal = connection.current;
    signal.throwIfAborted();
    const accountTemplate = browserRevision
      ? gradeTemplateColors.apply(userId, await myTemplatesApi.load({ signal })).find((item) => item.id === id)
      : undefined;
    signal.throwIfAborted();
    if (local) localGradeTemplates.remove(userId, id);
    else await myTemplatesApi.remove(id, { signal });
    if (signal.aborted) return false;
    if (!local || (browserRevision && !accountTemplate)) {
      try {
        gradeTemplateColors.save(userId, id, []);
      } catch {
        // Цвета удалённого шаблона больше не используются.
      }
    }
    setPersonal((current) => ({
      ...current,
      items: accountTemplate
        ? current.items.map((item) => item.id === id ? accountTemplate : item)
        : current.items.filter((item) => item.id !== id),
    }));
    return true;
  };

  return {
    catalog: catalog?.key === catalogKey ? catalog : { items: [], status: 'loading' },
    personal,
    retryCatalog: () => setCatalogAttempt((attempt) => attempt + 1),
    retryPersonal,
    save,
    remove,
  };
}
