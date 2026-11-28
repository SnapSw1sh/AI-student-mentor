const moscowDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: 'numeric',
});

export function suggestAdmissionYear(course, date = new Date()) {
  const courseNumber = Number(course);
  if (!Number.isInteger(courseNumber) || courseNumber < 1 || courseNumber > 6) return '';

  const parts = moscowDate.formatToParts(date);
  const year = Number(parts.find(({ type }) => type === 'year').value);
  const month = Number(parts.find(({ type }) => type === 'month').value);
  const academicYearStart = month >= 9 ? year : year - 1;
  return String(academicYearStart - courseNumber + 1);
}

export function isAdmissionYear(value) {
  return typeof value === 'string' && /^[1-9]\d{3}$/.test(value);
}
