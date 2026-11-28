import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EditPencilIcon, ChevronDownIcon } from '../../../shared/ui/icons';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError } from '../../../shared/api/httpClient';
import { useNotify } from '../../../shared/notifications/useNotify';
import { personalDataApi } from '../api/personalDataApi';
import { isAdmissionYear, suggestAdmissionYear } from '../lib/academicYear';
import styles from './PersonalDataForm.module.css';

// Направления и номера групп пока заданы локально. Подключение справочников описано в TODO.md, раздел «Профиль».
const PROGRAM_OPTIONS = [
  'Информатика и вычислительная техника',
  'Прикладная математика',
  'Инфокоммуникационные технологии и системы связи',
];

const GROUP_OPTIONS = ['1', '2', '3', '4', '5', '6'];
const SUBGROUP_OPTIONS = ['1', '2'];

// Бэк хранит в `year` курс, а не год поступления: в БД CHECK (year BETWEEN 1 AND 6).
const COURSE_OPTIONS = ['1', '2', '3', '4', '5', '6'];

function EditableField({ id, value, placeholder, onChange, error, inputMode, maxLength, required, describedBy }) {
  return (
    <label
      htmlFor={id}
      className={`${styles.field} ${error ? styles.fieldError : ''}`.trim()}
    >
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={styles.fieldInput}
      />
      <EditPencilIcon className={styles.fieldIcon} />
    </label>
  );
}

function ReadonlyField({ value, full }) {
  return (
    <div className={`${styles.field} ${full ? styles.fieldFull : ''} ${styles.fieldReadonly}`.trim()}>
      <span className={styles.fieldText}>{value}</span>
    </div>
  );
}

function SelectField({ id, value, placeholder, onChange, options, error, full, required, describedBy }) {
  return (
    <label
      htmlFor={id}
      className={`${styles.field} ${full ? styles.fieldFull : ''} ${error ? styles.fieldError : ''}`.trim()}
    >
      <select
        id={id}
        value={value}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={`${styles.fieldInput} ${styles.fieldSelect} ${!value ? styles.fieldPlaceholder : ''}`.trim()}
      >
        <option value="" disabled hidden>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <ChevronDownIcon className={styles.fieldIcon} />
    </label>
  );
}

function buildInitialForm(user) {
  const academicDetails = personalDataApi.readAcademicDetails(user);
  const course = user?.year != null ? String(user.year) : '';

  return {
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    faculty: '',
    program: '',
    year: course,
    admissionYear: isAdmissionYear(academicDetails.admissionYear)
      ? academicDetails.admissionYear
      : suggestAdmissionYear(course),
    group_name: user?.group_name ?? '',
    subgroup: SUBGROUP_OPTIONS.includes(academicDetails.subgroup) ? academicDetails.subgroup : '',
  };
}

export function PersonalDataForm({ setup = false }) {
  const { user, updateProfile } = useAuth();
  const userId = user?.user_id;
  const navigate = useNavigate();
  const notify = useNotify();
  const [form, setForm] = useState(() => ({
    ...buildInitialForm(user),
    ...(setup ? personalDataApi.readSetupDraft(userId) : {}),
  }));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (setup && userId) personalDataApi.saveSetupDraft(userId, form);
  }, [form, setup, userId]);

  const setFields = (fields) => {
    setForm((prev) => ({ ...prev, ...fields }));
    setSaved(false);
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(fields).forEach((name) => delete next[name]);
      return next;
    });
  };
  const setField = (name, value) => setFields({ [name]: value });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    // Факультет и направление пока только в состоянии формы и не блокируют сохранение.
    const next = {};
    ['first_name', 'last_name', 'group_name'].forEach((key) => {
      if (!form[key].toString().trim()) next[key] = true;
    });
    if (!COURSE_OPTIONS.includes(form.year)) next.year = true;
    if (!setup && !isAdmissionYear(form.admissionYear.trim())) next.admissionYear = true;
    if (!setup && !SUBGROUP_OPTIONS.includes(form.subgroup)) next.subgroup = true;
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const academicDetailsSaved = await personalDataApi.save(updateProfile, {
        ...form,
        admissionYear: isAdmissionYear(form.admissionYear.trim()) ? form.admissionYear : '',
        subgroup: SUBGROUP_OPTIONS.includes(form.subgroup) ? form.subgroup : '',
      });
      if (setup) {
        personalDataApi.clearSetupDraft(userId);
        if (!academicDetailsSaved && (form.admissionYear || form.subgroup)) {
          notify.error('Не удалось сохранить год поступления и подгруппу в браузере');
        }
        navigate('/', { replace: true });
        return;
      }
      setSaved(academicDetailsSaved);
      if (!academicDetailsSaved) {
        setServerError('Данные профиля отправлены. Не удалось сохранить год поступления и подгруппу в этом браузере.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setServerError('Проверьте введённые данные.');
      } else {
        setServerError('Не удалось сохранить. Попробуйте позже.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      <h2 className={styles.title}>Персональные данные</h2>
      {setup && <p className={styles.fieldNote}>Чтобы открыть разделы сайта, заполните имя, фамилию, курс и номер группы.</p>}

      <fieldset className={styles.fields} disabled={submitting} aria-label="Персональные данные">
        <div className={styles.row}>
          <div className={styles.col}>
            <label htmlFor="first_name" className={styles.label}>Имя</label>
            <EditableField
              id="first_name"
              value={form.first_name}
              placeholder="Имя"
              onChange={(v) => setField('first_name', v)}
              error={errors.first_name}
              required
              describedBy={errors.first_name ? 'first-name-error' : undefined}
            />
            {errors.first_name && <p id="first-name-error" className={styles.fieldErrorMessage}>Введите имя.</p>}
          </div>
          <div className={styles.col}>
            <label htmlFor="last_name" className={styles.label}>Фамилия</label>
            <EditableField
              id="last_name"
              value={form.last_name}
              placeholder="Фамилия"
              onChange={(v) => setField('last_name', v)}
              error={errors.last_name}
              required
              describedBy={errors.last_name ? 'last-name-error' : undefined}
            />
            {errors.last_name && <p id="last-name-error" className={styles.fieldErrorMessage}>Введите фамилию.</p>}
          </div>
        </div>

        <div className={styles.colFull}>
          <span className={styles.label}>E-mail</span>
          <ReadonlyField value={user?.email || 'name@edu.hse.ru'} full />
        </div>

        <div className={styles.row}>
          <div className={styles.col}>
            <span className={styles.label}>ВУЗ</span>
            <ReadonlyField value="НИУ ВШЭ" />
          </div>
          {!setup && <div className={styles.col}>
            <label htmlFor="faculty" className={styles.label}>Факультет</label>
            <EditableField
              id="faculty"
              value={form.faculty}
              placeholder="Факультет"
              onChange={(v) => setField('faculty', v)}
            />
          </div>}
        </div>

        {!setup && <div className={styles.colFull}>
          <label htmlFor="program" className={styles.label}>Направление</label>
          <SelectField
            id="program"
            value={form.program}
            placeholder="Выбрать направление"
            onChange={(v) => setField('program', v)}
            options={PROGRAM_OPTIONS}
            full
          />
        </div>}

        <div className={styles.row}>
          <div className={styles.col}>
            <label htmlFor="year" className={styles.label}>Курс</label>
            <SelectField
              id="year"
              value={form.year}
              placeholder="Выбрать курс"
              onChange={(v) => setFields({ year: v, admissionYear: suggestAdmissionYear(v) })}
              options={COURSE_OPTIONS}
              error={errors.year}
              required
              describedBy={errors.year ? 'course-error' : undefined}
            />
            {errors.year && <p id="course-error" className={styles.fieldErrorMessage}>Выберите курс.</p>}
          </div>
          <div className={styles.col}>
            <label htmlFor="admission_year" className={styles.label}>Год поступления</label>
            <EditableField
              id="admission_year"
              value={form.admissionYear}
              placeholder="ГГГГ"
              onChange={(v) => setField('admissionYear', v)}
              error={errors.admissionYear}
              inputMode="numeric"
              maxLength={4}
              required={!setup}
              describedBy={errors.admissionYear ? 'admission-year-error academic-details-note' : 'academic-details-note'}
            />
            {errors.admissionYear && (
              <p id="admission-year-error" className={styles.fieldErrorMessage}>Введите год поступления четырьмя цифрами.</p>
            )}
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.col}>
            <label htmlFor="group_name" className={styles.label}>Номер группы</label>
            <SelectField
              id="group_name"
              value={form.group_name}
              placeholder="Выбрать номер"
              onChange={(v) => setFields({ group_name: v, subgroup: '' })}
              options={form.group_name && !GROUP_OPTIONS.includes(form.group_name) ? [...GROUP_OPTIONS, form.group_name] : GROUP_OPTIONS}
              error={errors.group_name}
              required
              describedBy={errors.group_name ? 'group-error' : undefined}
            />
            {errors.group_name && <p id="group-error" className={styles.fieldErrorMessage}>Выберите номер группы.</p>}
          </div>
          <div className={styles.col}>
            <label htmlFor="subgroup" className={styles.label}>Подгруппа</label>
            <SelectField
              id="subgroup"
              value={form.subgroup}
              placeholder="Выбрать подгруппу"
              onChange={(v) => setField('subgroup', v)}
              options={SUBGROUP_OPTIONS}
              error={errors.subgroup}
              required={!setup}
              describedBy={errors.subgroup ? 'subgroup-error academic-details-note' : 'academic-details-note'}
            />
            {errors.subgroup && (
              <p id="subgroup-error" className={styles.fieldErrorMessage}>Выберите подгруппу.</p>
            )}
          </div>
        </div>
        <p id="academic-details-note" className={styles.fieldNote}>
          Год поступления и подгруппа пока сохраняются в этом браузере.
        </p>
      </fieldset>

      {serverError && <p className={styles.serverError} role="alert">{serverError}</p>}
      {saved && !serverError && <p className={styles.savedMessage}>Изменения сохранены.</p>}

      <div className={styles.actions}>
        {!setup && <Link to="/" className={styles.actionGhost}>Перейти на главную</Link>}
        <button type="submit" className={styles.actionPrimary} disabled={submitting}>
          {submitting ? 'Сохранение…' : setup ? 'Сохранить и продолжить' : 'Сохранить изменения'}
        </button>
      </div>
    </form>
  );
}
