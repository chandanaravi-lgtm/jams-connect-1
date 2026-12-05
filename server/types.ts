import type {
  AccountStatus,
  AnnouncementItem,
  AuditLogItem,
  CalendarEvent,
  Department,
  DoubtReply,
  NotificationItem,
  PasswordResetRequest,
  Section,
  Subject,
  TestQuestion,
  TextSize,
  ThemeMode,
  UserRole,
} from '../src/shared/types.ts';

export interface DbUser {
  id: string;
  role: UserRole;
  loginId: string;
  fullName: string;
  email: string;
  mobile: string;
  passwordHash: string;
  status: AccountStatus;
  mustChangePassword: boolean;
  tempPasswordExpiresAt: string | null;
  tempPasswordUsedAt: string | null;
  rejectionReason: string | null;
  uiPrefs: { theme: ThemeMode; textSize: TextSize };
  createdAt: string;
  updatedAt: string;
}

export interface DbEnrollment {
  id: string;
  studentId: string;
  departmentId: string;
  studyYear: number;
  semester: number;
  sectionId: string;
  academicYear: string;
  active: boolean;
  reason: string;
  createdAt: string;
}

export interface DbLecturerProfile {
  userId: string;
  departmentId: string;
  designation: string;
}

export interface DbClassOffering {
  id: string;
  subjectId: string;
  departmentId: string;
  semester: number;
  sectionId: string | null;
  lecturerId: string;
  academicYear: string;
}

export interface DbFileRecord {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  diskName: string;
  uploadedBy: string;
  createdAt: string;
}

export interface DbResource {
  id: string;
  kind: 'notes' | 'question_paper' | 'video';
  title: string;
  description: string;
  subjectId: string;
  departmentId: string;
  semester: number;
  sectionId: string | null;
  academicYear: string;
  unit: string;
  videoUrl: string | null;
  fileId: string | null;
  authorId: string;
  createdAt: string;
}

export interface DbAssignment {
  id: string;
  title: string;
  instructions: string;
  subjectId: string;
  departmentId: string;
  semester: number;
  sectionId: string | null;
  ownerId: string;
  dueAt: string;
  maxMarks: number;
  allowResubmit: boolean;
  allowLate: boolean;
  attachmentFileId: string | null;
  createdAt: string;
}

export interface DbSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  note: string;
  fileId: string | null;
  submittedAt: string;
  isLate: boolean;
  isCurrent: boolean;
}

export interface DbEvaluation {
  id: string;
  submissionId: string;
  marks: number | null;
  reward: string | null;
  remarks: string;
  feedbackFileId: string | null;
  evaluatedBy: string;
  evaluatedAt: string;
  releasedAt: string | null;
}

export interface DbTest {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  departmentId: string;
  semester: number;
  sectionId: string | null;
  ownerId: string;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  questions: TestQuestion[];
  createdAt: string;
}

export interface DbTestAttempt {
  id: string;
  testId: string;
  studentId: string;
  startedAt: string;
  submittedAt: string | null;
  answers: Record<string, number>;
  score: number | null;
  totalMarks: number | null;
  percentage: number | null;
}

export interface DbDoubt {
  id: string;
  studentId: string;
  subjectId: string;
  unit: string;
  title: string;
  question: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  replies: DoubtReply[];
}

export interface DbSession {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface DbBookmark {
  userId: string;
  resourceId: string;
}

export interface DbNotification extends NotificationItem {
  userId: string;
}

export interface DbAnnouncement extends AnnouncementItem {
  departmentId: string | null;
  sectionId: string | null;
  subjectId: string | null;
  authorId: string;
}

export interface DbCalendarEvent extends CalendarEvent {
  departmentId: string | null;
}

export interface DbState {
  academicYear: string;
  departments: Department[];
  sections: Section[];
  subjects: Subject[];
  users: DbUser[];
  enrollments: DbEnrollment[];
  lecturerProfiles: DbLecturerProfile[];
  classOfferings: DbClassOffering[];
  files: DbFileRecord[];
  resources: DbResource[];
  assignments: DbAssignment[];
  submissions: DbSubmission[];
  evaluations: DbEvaluation[];
  tests: DbTest[];
  testAttempts: DbTestAttempt[];
  announcements: DbAnnouncement[];
  doubts: DbDoubt[];
  calendarEvents: DbCalendarEvent[];
  passwordResets: PasswordResetRequest[];
  notifications: DbNotification[];
  bookmarks: DbBookmark[];
  auditLogs: AuditLogItem[];
  sessions: DbSession[];
}
