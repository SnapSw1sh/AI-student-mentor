export function needsProfileCompletion(user) {
  return user?.role === 'student' && (
    !user.first_name?.trim() ||
    !user.last_name?.trim() ||
    !Number.isInteger(user.year) || user.year < 1 || user.year > 6 ||
    !user.group_name?.trim()
  );
}
