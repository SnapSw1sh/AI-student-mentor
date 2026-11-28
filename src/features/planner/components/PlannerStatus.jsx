import { usePlannerNotes } from '../hooks/usePlannerNotes';
import styles from './PlannerStatus.module.css';

export function PlannerStatus() {
  const { status, retry } = usePlannerNotes();

  if (status === 'loading') return <p className={styles.status} role="status">Загружаем календарь…</p>;
  if (status !== 'error' && status !== 'import-error') return null;

  return (
    <div className={styles.status} role="alert">
      <span>{status === 'error' ? 'Не удалось загрузить календарь.' : 'Часть записей пока осталась в браузере.'}</span>
      <button type="button" className={styles.retry} onClick={retry}>Повторить</button>
    </div>
  );
}
