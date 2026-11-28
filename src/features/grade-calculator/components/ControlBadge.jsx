import { ControlLockIcon } from '../../../shared/ui/icons/ControlLockIcon';
import { CONTROL_TYPES, controlThreshold, controlType } from '../lib/controlRules';
import { formatPreciseGrade } from '../lib/gradeMath';
import styles from './ControlBadge.module.css';

export function ControlBadge({ component, state }) {
  const type = controlType(component);
  if (type === 'none') return null;
  const threshold = formatPreciseGrade(controlThreshold(component));
  const blocking = type === 'blocking';
  const title = blocking
    ? `Для итога нужно набрать не менее ${threshold}`
    : `Оценка ниже ${threshold} даёт нулевой вклад`;
  const label = CONTROL_TYPES.find((option) => option.id === type).label;
  let status = '';
  if (state === 'blocked') status = ' · не зачтён';
  if (state === 'zeroed') status = ' · вклад 0';

  return (
    <span className={`${styles.badge} ${blocking ? styles.block : styles.semi}`} title={title}>
      <ControlLockIcon className={styles.icon} open={!blocking} />
      {label}{status}
    </span>
  );
}
