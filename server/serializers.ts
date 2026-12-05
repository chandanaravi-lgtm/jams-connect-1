import type { DbState, DbUser } from './types.ts';
import type { UserSummary } from '../src/shared/types.ts';
import { normalizeTextSize, normalizeTheme } from '../src/shared/rules.ts';

export function toUserSummary(db: DbState, u: DbUser): UserSummary {
  let enrollment = null;
  if (u.role === 'student') {
    const enr = db.enrollments.find((e) => e.studentId === u.id && e.active);
    if (enr) {
      const dept = db.departments.find((d) => d.id === enr.departmentId);
      const sec = db.sections.find((s) => s.id === enr.sectionId);
      if (dept && sec) {
        enrollment = {
          departmentId: dept.id,
          departmentCode: dept.code,
          departmentName: dept.name,
          studyYear: enr.studyYear,
          semester: enr.semester,
          sectionId: sec.id,
          sectionCode: sec.code,
          academicYear: enr.academicYear,
        };
      }
    }
  }

  let lecturerProfile = null;
  if (u.role === 'lecturer') {
    const lp = db.lecturerProfiles.find((x) => x.userId === u.id);
    if (lp) {
      const dept = db.departments.find((d) => d.id === lp.departmentId);
      lecturerProfile = {
        departmentId: lp.departmentId,
        departmentCode: dept?.code ?? '',
        designation: lp.designation,
      };
    }
  }

  return {
    id: u.id,
    role: u.role,
    loginId: u.loginId,
    fullName: u.fullName,
    email: u.email,
    mobile: u.mobile,
    status: u.status,
    mustChangePassword: u.mustChangePassword,
    rejectionReason: u.rejectionReason,
    uiPrefs: {
      theme: normalizeTheme(u.uiPrefs?.theme),
      textSize: normalizeTextSize(u.uiPrefs?.textSize),
    },
    enrollment,
    lecturerProfile,
  };
}
