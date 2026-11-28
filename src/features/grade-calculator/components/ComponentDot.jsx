import { componentColor } from '../lib/componentColors';
import styles from './ComponentDot.module.css';

export function ComponentDot({ component }) {
  const color = componentColor(component);
  return (
    <span
      className={styles.dot}
      data-color={color}
      style={color.startsWith('#') ? { backgroundColor: color } : undefined}
      aria-hidden="true"
    />
  );
}
