import { useEffect, useId, useRef, useState } from 'react';
import { ColorPalette } from '../../../shared/ui/ColorPalette';
import { componentHexColor } from '../lib/componentColors';
import { ComponentDot } from './ComponentDot';
import styles from './ComponentColorPicker.module.css';

export function ComponentColorPicker({ row, label, onChange }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);
  const paletteId = useId();
  const paletteLabel = `Цвет компонента «${label}»`;

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event) => {
      if (!container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      ref={container}
      className={styles.picker}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={paletteLabel}
        title={paletteLabel}
        aria-expanded={open}
        aria-controls={open ? paletteId : undefined}
        onClick={() => setOpen((previous) => !previous)}
      >
        <ComponentDot component={row} />
      </button>
      {open && (
        <div id={paletteId} className={styles.panel} role="group" aria-label={paletteLabel}>
          <span className={styles.label}>Цвет</span>
          <ColorPalette value={componentHexColor(row)} onChange={onChange} />
          <div className={styles.actions}>
            <button type="button" className={styles.done} onClick={close}>Готово</button>
            <button type="button" className={styles.reset} aria-pressed={!row.color} onClick={() => onChange(null)}>
              По умолчанию
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
