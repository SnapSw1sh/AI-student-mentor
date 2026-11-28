import { useId, useState } from 'react';
import { ApiError } from '../../../shared/api/httpClient';
import { describeError } from '../../../shared/notifications/describeError';
import { Modal } from '../../../shared/ui/Modal';
import { hasSemiBlocking } from '../lib/controlRules';
import { readTemplateFile } from '../lib/templateFile';
import styles from './TemplateImportDialog.module.css';

export function TemplateImportDialog({ templates, ready, onImport, onClose }) {
  const [template, setTemplate] = useState(null);
  const [name, setName] = useState('');
  const [fileError, setFileError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [nameError, setNameError] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const id = useId();
  const trimmed = name.trim();
  const duplicate = Boolean(trimmed) && templates.some((item) => item.name.toLowerCase() === trimmed.toLowerCase());
  const collision = duplicate ? 'Имя уже занято. Введите другое название.' : nameError;

  const chooseFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setTemplate(null);
    setName('');
    setNameError('');
    setRequestError('');
    setFileError('');
    setReading(true);
    try {
      const imported = await readTemplateFile(file);
      setTemplate(imported);
      setName(imported.name);
    } catch (error) {
      setFileError(error.message);
    } finally {
      setReading(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!template || !ready || saving || duplicate) return;
    if (!trimmed || trimmed.length > 60) {
      setNameError('Введите название длиной до 60 символов.');
      return;
    }
    setSaving(true);
    setRequestError('');
    try {
      if (await onImport({ ...template, name: trimmed })) onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setNameError('Имя уже занято. Введите другое название.');
      } else if (error.name !== 'AbortError') {
        setRequestError(describeError(error));
      }
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Modal
      open
      title="Импорт шаблона"
      onClose={close}
      footer={
        <>
          <button type="submit" form={id} className={styles.primary} disabled={!ready || !template || reading || saving || duplicate}>
            {saving ? 'Сохраняем…' : 'Импортировать'}
          </button>
          <button type="button" className={styles.secondary} disabled={saving} onClick={close}>Отмена</button>
        </>
      }
    >
      <form id={id} className={styles.form} onSubmit={submit} noValidate>
        <label className={styles.field}>
          <span>Файл шаблона (.json)</span>
          <input
            className={styles.file}
            type="file"
            accept=".json,application/json"
            disabled={saving || reading}
            aria-describedby={fileError ? `${id}-file-error` : undefined}
            onChange={chooseFile}
          />
        </label>
        {reading && <p className={styles.help} role="status">Читаем файл…</p>}
        {fileError && <p id={`${id}-file-error`} className={styles.error} role="alert">{fileError}</p>}
        {template && (
          <>
            <label className={styles.field}>
              <span>Название шаблона</span>
              <input
                value={name}
                className={styles.input}
                maxLength={60}
                disabled={saving}
                aria-invalid={Boolean(collision)}
                aria-describedby={collision ? `${id}-name-error` : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError('');
                }}
              />
            </label>
            {collision && <p id={`${id}-name-error`} className={styles.error} role="alert">{collision}</p>}
            <p className={styles.help}>Компонентов: {template.components.length}</p>
            {hasSemiBlocking(template.components) && (
              <p className={styles.help}>Шаблон с полублоком сохранится в этом браузере.</p>
            )}
          </>
        )}
        {!ready && <p className={styles.help}>Дождитесь загрузки списка личных шаблонов.</p>}
        {requestError && <p className={styles.error} role="alert">{requestError}</p>}
      </form>
    </Modal>
  );
}
