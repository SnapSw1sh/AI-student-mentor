const storageKey = (userId) => `student-mentor:profile:academic:${userId}`;
const draftKey = (userId) => `student-mentor:profile:setup-draft:${userId}`;
const draftFields = ['first_name', 'last_name', 'year', 'group_name', 'admissionYear', 'subgroup'];

const setupFields = (form) => Object.fromEntries(
  draftFields.filter((field) => typeof form?.[field] === 'string').map((field) => [field, form[field]]),
);

// TODO(backend): подключить год поступления и подгруппу к GET/PATCH /api/users/me после согласования контракта (PROBLEMS.md #29, TODO.md «Профиль»).
export const personalDataApi = {
  readSetupDraft(userId) {
    try {
      return setupFields(JSON.parse(window.localStorage.getItem(draftKey(userId)) ?? '{}'));
    } catch {
      return {};
    }
  },

  saveSetupDraft(userId, draft) {
    try {
      window.localStorage.setItem(draftKey(userId), JSON.stringify(setupFields(draft)));
    } catch {
      // Черновик необязателен. Профиль можно заполнить и с отключённым хранилищем.
    }
  },

  clearSetupDraft(userId) {
    try {
      window.localStorage.removeItem(draftKey(userId));
    } catch {
      // Заполненный серверный профиль больше не подставляет черновик.
    }
  },

  readAcademicDetails(user) {
    if (!user?.user_id) return {};

    try {
      const details = JSON.parse(window.localStorage.getItem(storageKey(user.user_id)) ?? 'null');
      return {
        admissionYear: details?.admissionYear,
        subgroup: details?.groupName === user.group_name ? details?.subgroup : undefined,
      };
    } catch {
      // Недоступное хранилище или повреждённая запись не мешают открыть профиль.
      return {};
    }
  },

  async save(updateProfile, form) {
    const profile = await updateProfile({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      year: Number(form.year),
      group_name: form.group_name.trim(),
    });

    if (!profile?.user_id) return false;

    try {
      window.localStorage.setItem(storageKey(profile.user_id), JSON.stringify({
        admissionYear: form.admissionYear.trim(),
        subgroup: form.subgroup,
        groupName: profile.group_name,
      }));
      return true;
    } catch {
      // Серверная часть профиля уже сохранена. Форма отдельно сообщает об этой ошибке.
      return false;
    }
  },
};
