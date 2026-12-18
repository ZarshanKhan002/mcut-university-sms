export const ROLES = {
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
};

export function isAdmin(profile)   { return profile?.role === ROLES.ADMIN; }
export function isTeacher(profile) { return profile?.role === ROLES.TEACHER; }
export function isStudent(profile) { return profile?.role === ROLES.STUDENT; }

export function canSeeNav(profile, item) {
  if (!item.roles) return true;
  return item.roles.includes(profile?.role);
}
