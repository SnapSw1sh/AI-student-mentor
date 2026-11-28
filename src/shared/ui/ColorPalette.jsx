import { COLOR_PALETTE } from '../lib/colorPalette';
import { CheckIcon } from './icons';
import styles from './ColorPalette.module.css';

export function ColorPalette({ value, onChange }) {
  const selected = value.toLowerCase();

  return (
    <div className={styles.palette}>
      {COLOR_PALETTE.map((color) => {
        const current = color.toLowerCase() === selected;
        return (
          <button
            key={color}
            type="button"
            className={styles.swatch}
            style={{ background: color }}
            aria-label={`Цвет ${color}`}
            aria-pressed={current}
            onClick={() => onChange(color)}
          >
            {current && <CheckIcon className={styles.swatchCheck} />}
          </button>
        );
      })}
      <label className={styles.custom} title="Свой цвет">
        <input
          type="color"
          value={selected}
          onChange={(event) => {
            const color = event.target.value;
            if (color !== selected) onChange(color);
          }}
          aria-label="Свой цвет"
        />
        <span>Свой</span>
      </label>
    </div>
  );
}
