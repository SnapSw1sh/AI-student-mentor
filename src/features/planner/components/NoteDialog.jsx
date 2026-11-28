import { useId, useState } from 'react';
import { Modal } from '../../../shared/ui/Modal';
import { MAX_NOTE_TAGS } from '../api/plannerApi';
import { usePlannerNotes } from '../hooks/usePlannerNotes';
import { TagInput } from './TagInput';
import styles from './NoteDialog.module.css';

const TITLE_MAX = 80;
const DESCRIPTION_MAX = 500;

// Своё окно до макета дизайнера: название, даты (заметка на несколько дней — это начало и
// конец), теги и описание. Цвет заметки — цвет её первого тега. Компонент монтируется заново на каждое открытие (key у родителя),
// поэтому поля берутся из заметки только при старте.
export function NoteDialog({ note, onSave, onDelete, onClose }) {
  const isEdit = Boolean(note.id);
  const [title, setTitle] = useState(note.title ?? '');
  const [start, setStart] = useState(note.start);
  const [end, setEnd] = useState(note.end ?? note.start);
  const [tagIds, setTagIds] = useState(note.tagIds ?? []);
  const [description, setDescription] = useState(note.description ?? '');
  const { tags } = usePlannerNotes();
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);
  const [tagPending, setTagPending] = useState(false);
  const busy = pending || tagPending;
  const formId = useId();

  const handleStartChange = (value) => {
    setStart(value);
    // Сдвинули начало позже конца — конец едет следом, чтобы не ловить ошибку на ровном месте.
    if (value && end && value > end) setEnd(value);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const nextErrors = {};
    if (!title.trim()) nextErrors.title = 'Введите название.';
    if (!start) nextErrors.start = 'Укажите дату начала.';
    if (!end) nextErrors.end = 'Укажите дату окончания.';
    else if (start && end < start) nextErrors.end = 'Окончание не может быть раньше начала.';
    if (tagIds.length > MAX_NOTE_TAGS) nextErrors.tags = `К заметке можно добавить до ${MAX_NOTE_TAGS} тегов.`;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    // Тег могли удалить, пока окно было открыто, — в заметку он не попадает.
    const existing = new Set(tags.map((t) => t.id));
    setPending(true);
    try {
      await onSave({ title: title.trim(), start, end, tagIds: tagIds.filter((id) => existing.has(id)), description: description.trim() });
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    setPending(true);
    try {
      await onDelete();
    } finally {
      setPending(false);
    }
  };

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      open
      title={isEdit ? 'Заметка' : 'Новая заметка'}
      onClose={close}
      footer={
        <>
          <button type="submit" form={formId} className={styles.primary} disabled={busy}>
            {pending ? 'Подождите…' : isEdit ? 'Сохранить' : 'Добавить'}
          </button>
          <button type="button" className={styles.secondary} onClick={close} disabled={busy}>
            Отмена
          </button>
          {isEdit && (
            <button type="button" className={styles.delete} onClick={handleDelete} disabled={busy}>
              Удалить
            </button>
          )}
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
        <label className={styles.field}>
          <span className={styles.label}>Название</span>
          <input
            className={`${styles.input} ${errors.title ? styles.invalid : ''}`.trim()}
            value={title}
            maxLength={TITLE_MAX}
            placeholder="Например, «Сдать отчёт по БД»"
            aria-invalid={Boolean(errors.title)}
            disabled={pending}
            onChange={(e) => setTitle(e.target.value)}
            data-autofocus
          />
          {errors.title && <span className={styles.error}>{errors.title}</span>}
        </label>

        <div className={styles.dates}>
          <label className={styles.field}>
            <span className={styles.label}>Начало</span>
            <input
              type="date"
              className={`${styles.input} ${errors.start ? styles.invalid : ''}`.trim()}
              value={start}
              aria-invalid={Boolean(errors.start)}
              disabled={pending}
              onChange={(e) => handleStartChange(e.target.value)}
            />
            {errors.start && <span className={styles.error}>{errors.start}</span>}
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Окончание</span>
            <input
              type="date"
              className={`${styles.input} ${errors.end ? styles.invalid : ''}`.trim()}
              value={end}
              min={start || undefined}
              aria-invalid={Boolean(errors.end)}
              disabled={pending}
              onChange={(e) => setEnd(e.target.value)}
            />
            {errors.end && <span className={styles.error}>{errors.end}</span>}
          </label>
        </div>

        <div className={styles.field}>
          <span className={styles.label}>Теги</span>
          <TagInput
            value={tagIds}
            onChange={setTagIds}
            onPendingChange={setTagPending}
            disabled={pending}
            maxTags={MAX_NOTE_TAGS}
          />
          {errors.tags && <span className={styles.error}>{errors.tags}</span>}
          <span className={styles.hint}>Первый тег задаёт цвет заметки — порядок можно менять перетаскиванием.</span>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>Описание</span>
          <textarea
            className={`${styles.input} ${styles.textarea}`}
            value={description}
            maxLength={DESCRIPTION_MAX}
            rows={3}
            disabled={pending}
            placeholder="Необязательно"
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      </form>
    </Modal>
  );
}
