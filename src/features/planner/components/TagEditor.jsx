import { useRef, useState } from 'react';
import { ColorPalette } from '../../../shared/ui/ColorPalette';
import { usePlannerNotes } from '../hooks/usePlannerNotes';
import { toneFromColor } from '../lib/color';
import { toneStyle } from '../lib/noteTone';
import styles from './TagEditor.module.css';

const TAG_NAME_MAX = 30;

// Настройки тега: название, цвет из палитры или любой свой, удаление. Меняет сам тег, а не
// заметку, поэтому изменения сразу видны во всех заметках с ним — как в Notion.
export function TagEditor({ tag, onClose }) {
  const { tags, updateTag, deleteTag } = usePlannerNotes();
  const [name, setName] = useState(tag.name);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const nameRequest = useRef(null);

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed === tag.name) return true;
    if (!trimmed) {
      setError('Введите название.');
      return false;
    }
    const taken = tags.some(
      (t) => t.id !== tag.id && t.name.toLocaleLowerCase('ru') === trimmed.toLocaleLowerCase('ru'),
    );
    if (taken) {
      setError('Такой тег уже есть.');
      return false;
    }
    setError('');
    if (nameRequest.current?.name === trimmed) return nameRequest.current.promise;
    const promise = updateTag(tag.id, { name: trimmed }).finally(() => {
      if (nameRequest.current?.promise === promise) nameRequest.current = null;
    });
    nameRequest.current = { name: trimmed, promise };
    return promise;
  };

  const handleDone = async () => {
    if (await commitName()) onClose();
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      if (await deleteTag(tag.id)) onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={styles.panel} role="group" aria-label={`Настройки тега «${tag.name}»`}>
      <div className={styles.head}>
        <span className={styles.preview} style={toneStyle(toneFromColor(tag.color))}>
          {name.trim() || tag.name}
        </span>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Название</span>
        <input
          className={`${styles.input} ${error ? styles.invalid : ''}`.trim()}
          value={name}
          maxLength={TAG_NAME_MAX}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleDone();
            }
          }}
          aria-invalid={Boolean(error)}
        />
        {error && <span className={styles.error}>{error}</span>}
      </label>

      <div className={styles.field}>
        <span className={styles.label}>Цвет</span>
        <ColorPalette value={tag.color} onChange={(color) => updateTag(tag.id, { color })} />
      </div>

      <div className={styles.actions}>
        <button type="button" className={styles.done} onClick={handleDone} disabled={deleting}>
          Готово
        </button>
        <button type="button" className={styles.delete} onClick={handleDelete} disabled={deleting}>
          {confirmDelete ? 'Удалить из всех заметок?' : 'Удалить тег'}
        </button>
      </div>
    </div>
  );
}
