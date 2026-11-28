import { useId, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError } from '../../../shared/api/httpClient';
import { useNotify } from '../../../shared/notifications/useNotify';
import { Modal } from '../../../shared/ui/Modal';
import { ChevronDownIcon, DownloadIcon } from '../../../shared/ui/icons';
import { projectScores } from '../api/gradeApi';
import { COURSES, DEFAULT_COURSE } from '../data/courses';
import { useGradeTemplates } from '../hooks/useGradeTemplates';
import { useTemplateScores } from '../hooks/useTemplateScores';
import { downloadTemplate } from '../lib/templateFile';
import {
  areWeightsValid,
  calculate,
  isGradeInput,
  isTargetInput,
  parseTarget,
} from '../lib/gradeMath';
import {
  createDefaultRows,
  rowsToCalculation,
  rowsToTemplate,
  templateToRows,
  validateForSave,
} from '../lib/customFormula';
import { CustomFormulaEditor } from './CustomFormulaEditor';
import { FormulaRow } from './FormulaRow';
import { ResultPanel } from './ResultPanel';
import { ScoreInputs } from './ScoreInputs';
import { TemplateImportDialog } from './TemplateImportDialog';
import styles from './GradeCalculator.module.css';

const TABS = [
  { id: 'template', label: 'Шаблон' },
  { id: 'custom', label: 'Своя формула' },
];

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function GradeCalculator() {
  const { user } = useAuth();
  const userId = user?.user_id;
  const notify = useNotify();

  const [tab, setTab] = useState('template');
  const [course, setCourse] = useState(DEFAULT_COURSE);
  const [templateId, setTemplateId] = useState('');
  const [customRows, setCustomRows] = useState(createDefaultRows);
  const [templateName, setTemplateName] = useState('');
  const [saveErrors, setSaveErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [templateAction, setTemplateAction] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [mode, setMode] = useState('average');
  const [customTarget, setCustomTarget] = useState('');
  // Первый расчёт — по кнопке, дальше результат пересчитывается на каждое изменение.
  const [calculatedFor, setCalculatedFor] = useState(null);
  const subjectSelectId = useId();
  const courseSelectId = useId();

  const { catalog, personal, retryCatalog, retryPersonal, save, remove } =
    useGradeTemplates(userId, user?.program_id, course, notify);
  const courseSubjects = catalog.items;
  const myTemplates = personal.items;
  const editingTemplate = myTemplates.find((item) => item.id === editingId);
  const availableTemplates = [...courseSubjects, ...myTemplates];
  const selectedTemplate = availableTemplates.find((t) => t.id === templateId) ?? availableTemplates[0];
  const scoreState = useTemplateScores(userId, selectedTemplate, notify);
  const scores = selectedTemplate ? projectScores(scoreState.data.scores, selectedTemplate.components) : {};
  const scoresReady = scoreState.status !== 'loading' && scoreState.status !== 'load-error';
  const isCustom = tab === 'custom';
  const target = isCustom ? customTarget : scoreState.data.target;
  const activeCalculation = isCustom ? 'custom' : selectedTemplate?.id;
  const calculated = calculatedFor === activeCalculation;
  const loadingTemplates = catalog.status === 'loading' || personal.status === 'loading';
  const personalReady = personal.status === 'ready' || personal.status === 'import-error';

  let components = null;
  let weights = {};
  let currentScores = scores;
  if (isCustom) {
    ({ components, weights, scores: currentScores } = rowsToCalculation(customRows));
  } else if (selectedTemplate) {
    components = selectedTemplate.components;
    weights = Object.fromEntries(components.map((c) => [c.key, c.weight]));
  }

  const weightsValid = !isCustom || areWeightsValid(weights);

  const result =
    calculated && components && weightsValid && (isCustom || scoresReady)
      ? calculate({ components, weights, scores: currentScores, target: parseTarget(target) })
      : null;

  const selectTemplate = (id) => {
    setTemplateId(id);
    setCalculatedFor(null);
  };

  const handleCourseChange = (value) => {
    setCourse(Number(value));
    // Свой шаблон к курсу не привязан, поэтому его выбор сохраняется.
    if (selectedTemplate?.custom) setTemplateId(selectedTemplate.id);
    else selectTemplate('');
  };

  const handleScoreChange = (key, value) => {
    if (!isGradeInput(value)) return;
    scoreState.update((previous) => ({ ...previous, scores: { ...previous.scores, [key]: value } }));
  };

  const handleItemChange = (key, index, value) => {
    if (!isGradeInput(value)) return;
    scoreState.update((previous) => {
      const saved = previous.scores[key];
      const items = Array.isArray(saved) ? [...saved] : [];
      items[index] = value;
      return { ...previous, scores: { ...previous.scores, [key]: items } };
    });
  };

  // В поле одна оценка: если к «8» дописали «9», берём новую цифру, а не отбрасываем ввод —
  // иначе сменить оценку можно было только стерев старую.
  const handleTargetChange = (value) => {
    const next = isTargetInput(value) ? value : value.slice(-1);
    if (!isTargetInput(next)) return;
    if (isCustom) setCustomTarget(next);
    else scoreState.update((previous) => ({ ...previous, target: next }));
  };

  const handleSave = async () => {
    if (templateAction || !personalReady) return;
    const errors = validateForSave(customRows, templateName);
    if (editingId && !editingTemplate) errors.name = 'Шаблон больше не доступен.';
    if (myTemplates.some((item) => item.id !== editingId && sameName(item.name, templateName))) {
      errors.name = 'Шаблон с таким названием уже есть.';
    }
    setSaveErrors(errors);
    if (Object.keys(errors).length) return;

    setTemplateAction('save');
    try {
      if (editingTemplate) await scoreState.settle(editingTemplate);
      const saved = await save(rowsToTemplate(customRows, templateName), editingTemplate);
      if (!saved) return;
      setEditingId(saved.id);
      setTemplateId(saved.id);
      notify.success(
        editingTemplate ? `Шаблон «${saved.name}» обновлён` : `Шаблон «${saved.name}» сохранён`,
        saved.local ? 'Он доступен в этом браузере.' : 'Он во вкладке «Шаблон», в группе «Мои шаблоны».',
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setSaveErrors({ name: 'Шаблон с таким названием уже есть.' });
      } else if (error.name !== 'AbortError') {
        notify.error('Не удалось сохранить шаблон', error);
      }
    } finally {
      setTemplateAction(null);
    }
  };

  const handleImport = async (template) => {
    const saved = await save(template);
    if (!saved) return false;
    selectTemplate(saved.id);
    setTab('template');
    notify.success(`Шаблон «${saved.name}» импортирован`, saved.local ? 'Он доступен в этом браузере.' : '');
    return true;
  };

  const handleDownload = () => {
    try {
      downloadTemplate(selectedTemplate);
    } catch (error) {
      notify.error('Не удалось скачать шаблон', error);
    }
  };

  const handleEditTemplate = () => {
    setCustomRows(templateToRows(selectedTemplate));
    setEditingId(selectedTemplate.id);
    setTemplateName(selectedTemplate.name);
    setSaveErrors({});
    setTab('custom');
  };

  const startNewFormula = () => {
    setEditingId(null);
    setCustomRows(createDefaultRows());
    setTemplateName('');
    setCustomTarget('');
    setSaveErrors({});
    setCalculatedFor(null);
  };

  const confirmDelete = async () => {
    if (templateAction || !deleteTarget) return;
    setTemplateAction('delete');
    try {
      await scoreState.settle(deleteTarget);
      if (!await remove(deleteTarget)) return;
      scoreState.forget(deleteTarget.id);
      notify.info(deleteTarget.browserRevision
        ? 'Изменения в браузере сброшены'
        : `Шаблон «${deleteTarget.name}» удалён`);
      if (templateId === deleteTarget.id) selectTemplate(deleteTarget.browserRevision ? deleteTarget.id : '');
      if (editingId === deleteTarget.id) setEditingId(null);
      setDeleteTarget(null);
    } catch (error) {
      if (error.name !== 'AbortError') notify.error('Не удалось удалить шаблон', error);
    } finally {
      setTemplateAction(null);
    }
  };

  let emptyMessage = 'Нажмите «Посчитать», чтобы увидеть результат';
  if (!isCustom && !components && loadingTemplates) emptyMessage = 'Загружаем шаблоны…';
  else if (!isCustom && !components && (catalog.status === 'error' || personal.status === 'error')) {
    emptyMessage = 'Не удалось загрузить шаблоны.';
  } else if (!components) emptyMessage = 'Для этого курса пока нет шаблонов — попробуйте «Свою формулу»';
  else if (!isCustom && !scoresReady) {
    emptyMessage = scoreState.status === 'load-error' ? 'Не удалось загрузить оценки.' : 'Загружаем оценки…';
  } else if (!weightsValid) emptyMessage = 'Сумма коэффициентов должна быть равна 1';

  return (
    <section className={styles.card} aria-labelledby={`${subjectSelectId}-title`}>
      <div className={styles.form}>
        <header className={styles.intro}>
          <h2 id={`${subjectSelectId}-title`} className={styles.title}>
            Калькулятор оценок
          </h2>
          <p className={styles.subtitle}>
            Рассчитайте текущий балл и узнайте, что нужно для желаемой оценки.
          </p>
        </header>

        <div className={styles.formulaBar}>
          <div className={styles.tabs} role="group" aria-label="Источник формулы">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`${styles.tab} ${tab === t.id ? styles.tabActive : ''}`.trim()}
                aria-pressed={tab === t.id}
                disabled={Boolean(templateAction)}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {isCustom && editingTemplate && (
            <button type="button" className={styles.linkButton} onClick={startNewFormula} disabled={Boolean(templateAction)}>
              Новая формула
            </button>
          )}
        </div>

        {personal.status === 'error' && (
          <RequestMessage text="Не удалось загрузить личные шаблоны." onRetry={retryPersonal} />
        )}
        {personal.status === 'import-error' && (
          <RequestMessage text="Часть шаблонов пока осталась в браузере." onRetry={retryPersonal} />
        )}

        {isCustom ? (
          <CustomFormulaEditor
            rows={customRows}
            onRowsChange={setCustomRows}
            templateName={templateName}
            onTemplateNameChange={(value) => {
              setTemplateName(value);
              if (saveErrors.name) setSaveErrors((prev) => ({ ...prev, name: undefined }));
            }}
            onSave={handleSave}
            saveErrors={saveErrors}
            saveDisabled={!personalReady || Boolean(templateAction)}
            saving={templateAction === 'save'}
            editing={Boolean(editingTemplate)}
          />
        ) : (
          <>
            <div className={styles.selects}>
              <div className={`${styles.selectField} ${styles.subjectField}`}>
                <label htmlFor={subjectSelectId} className={styles.fieldLabel}>
                  Предмет
                </label>
                <span className={styles.selectBox}>
                  <select
                    id={subjectSelectId}
                    className={styles.select}
                    value={selectedTemplate?.id ?? ''}
                    disabled={availableTemplates.length === 0}
                    onChange={(e) => selectTemplate(e.target.value)}
                  >
                    {availableTemplates.length === 0 && (
                      <option value="">{loadingTemplates ? 'Загружаем…' : 'Нет шаблонов'}</option>
                    )}
                    {courseSubjects.length > 0 && (
                      <optgroup label={`${course} курс`}>
                        {courseSubjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {myTemplates.length > 0 && (
                      <optgroup label="Мои шаблоны">
                        {myTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <ChevronDownIcon className={styles.selectIcon} />
                </span>
              </div>
              <div className={`${styles.selectField} ${styles.courseField}`}>
                <label htmlFor={courseSelectId} className={styles.fieldLabel}>
                  Курс
                </label>
                <span className={styles.selectBox}>
                  <select
                    id={courseSelectId}
                    className={styles.select}
                    value={course}
                    onChange={(e) => handleCourseChange(e.target.value)}
                  >
                    {COURSES.map((c) => (
                      <option key={c} value={c}>
                        {c} курс
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon className={styles.selectIcon} />
                </span>
              </div>
            </div>

            {catalog.status === 'error' && (
              <RequestMessage text="Не удалось загрузить шаблоны предметов." onRetry={retryCatalog} />
            )}

            <div className={styles.templateActions} role="group" aria-label="Мои шаблоны">
              <button type="button" className={styles.linkButton} disabled={Boolean(templateAction)} onClick={() => setImportOpen(true)}>
                Импортировать
              </button>
              {selectedTemplate?.custom && (
                <>
                  <button type="button" className={styles.linkButton} onClick={handleDownload}>
                    <DownloadIcon className={styles.downloadIcon} />
                    Скачать JSON
                  </button>
                  <button type="button" className={styles.linkButton} onClick={handleEditTemplate}>
                    Изменить в «Своей формуле»
                  </button>
                  <button
                    type="button"
                    className={`${styles.linkButton} ${styles.linkDanger}`}
                    onClick={() => setDeleteTarget(selectedTemplate)}
                  >
                    {selectedTemplate.browserRevision ? 'Сбросить правки в браузере' : 'Удалить шаблон'}
                  </button>
                </>
              )}
            </div>
            {selectedTemplate?.local && (
              <RequestMessage text={selectedTemplate.browserRevision
                ? 'Правки шаблона и оценки сохраняются в этом браузере.'
                : 'Шаблон и оценки хранятся в этом браузере.'}
              />
            )}

            {components && (
              <>
                <div className={styles.block}>
                  <span className={styles.fieldLabel}>Формула по предмету</span>
                  <FormulaRow components={components} weights={weights} />
                </div>

                <div className={styles.block}>
                  <span className={styles.fieldLabel}>Ваши баллы</span>
                  {scoresReady && (
                    <ScoreInputs
                      key={selectedTemplate.id}
                      components={components}
                      scores={scores}
                      onScoreChange={handleScoreChange}
                      onItemChange={handleItemChange}
                    />
                  )}
                  {scoreState.status === 'loading' && <RequestMessage text="Загружаем оценки…" />}
                  {scoreState.status === 'load-error' && (
                    <RequestMessage text="Не удалось загрузить оценки." onRetry={scoreState.retry} />
                  )}
                  {scoreState.status === 'save-error' && (
                    <RequestMessage text="Не удалось сохранить оценки." onRetry={scoreState.retry} />
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <ResultPanel
        result={result}
        emptyMessage={emptyMessage}
        mode={mode}
        onModeChange={setMode}
        target={target}
        onTargetChange={handleTargetChange}
        onCalculate={() => setCalculatedFor(activeCalculation)}
        calculateDisabled={!components || !weightsValid || (!isCustom && !scoresReady)}
      />

      {importOpen && (
        <TemplateImportDialog
          templates={myTemplates}
          ready={personalReady}
          onImport={handleImport}
          onClose={() => setImportOpen(false)}
        />
      )}

      <Modal
        open={Boolean(deleteTarget)}
        size="sm"
        title={deleteTarget?.browserRevision ? 'Сбросить правки в браузере?' : 'Удалить шаблон?'}
        onClose={() => { if (!templateAction) setDeleteTarget(null); }}
        footer={
          <>
            <button type="button" className={styles.dangerButton} onClick={confirmDelete} disabled={Boolean(templateAction)}>
              {templateAction === 'delete' ? 'Подождите…' : deleteTarget?.browserRevision ? 'Сбросить' : 'Удалить'}
            </button>
            <button type="button" className={styles.ghostButton} onClick={() => setDeleteTarget(null)} disabled={Boolean(templateAction)}>
              Отмена
            </button>
          </>
        }
      >
        <p className={styles.modalText}>
          {deleteTarget?.browserRevision
            ? 'Правки формулы и локальные оценки будут удалены. Если шаблон есть в аккаунте, откроется его версия из аккаунта.'
            : `Шаблон «${deleteTarget?.name}» пропадёт из списка. Это действие нельзя отменить.`}
        </p>
      </Modal>
    </section>
  );
}

function RequestMessage({ text, onRetry }) {
  return (
    <div className={styles.requestMessage} role={onRetry ? 'alert' : 'status'}>
      <span>{text}</span>
      {onRetry && <button type="button" className={styles.linkButton} onClick={onRetry}>Повторить</button>}
    </div>
  );
}
