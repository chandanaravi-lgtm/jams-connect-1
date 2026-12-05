export type UserRole = 'student' | 'lecturer' | 'admin';
export type AccountStatus = 'active' | 'pending' | 'suspended' | 'rejected';
export type ThemeMode = 'light' | 'dark';
export type TextSize = 'normal' | 'large';

export interface FileRef {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

export interface Section {
  id: string;
  code: string;
  active: boolean;
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  departmentCode: string;
  semester: number;
  active: boolean;
}

export interface StudentEnrollment {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  studyYear: number;
  semester: number;
  sectionId: string;
  sectionCode: string;
  academicYear: string;
}

export interface UserSummary {
  id: string;
  role: UserRole;
  loginId: string;
  fullName: string;
  email: string;
  mobile: string;
  status: AccountStatus;
  mustChangePassword: boolean;
  rejectionReason?: string | null;
  uiPrefs: {
    theme: ThemeMode;
    textSize: TextSize;
  };
  enrollment?: StudentEnrollment | null;
  lecturerProfile?: {
    departmentId: string;
    departmentCode: string;
    designation: string;
  } | null;
}

export interface ClassOffering {
  id: string;
  subjectId: string;
  subject: { id: string; code: string; title: string };
  departmentId: string;
  departmentCode: string;
  semester: number;
  sectionId: string | null;
  section: string | null;
  lecturerId: string;
  lecturerName: string;
  academicYear: string;
}

export interface ResourceItem {
  id: string;
  kind: 'notes' | 'question_paper' | 'video';
  title: string;
  description: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  departmentCode: string;
  semester: number;
  sectionCode: string | null;
  academicYear: string;
  unit: string;
  videoUrl?: string | null;
  file?: FileRef | null;
  authorName: string;
  createdAt: string;
  bookmarked?: boolean;
}

export interface AssignmentEvaluation {
  marks: number | null;
  reward: string | null;
  remarks: string;
  evaluatedAt: string;
  feedbackFileId: string | null;
  feedbackFile?: FileRef | null;
}

export interface StudentAssignment {
  id: string;
  title: string;
  instructions: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  departmentCode: string;
  semester: number;
  sectionCode: string | null;
  dueAt: string;
  maxMarks: number;
  allowResubmit: boolean;
  allowLate: boolean;
  lecturerName: string;
  bucket: 'given' | 'submitted' | 'overdue';
  attachment?: FileRef | null;
  submission: {
    id: string;
    note: string;
    submittedAt: string;
    isLate: boolean;
    file?: FileRef | null;
  } | null;
  evaluation: AssignmentEvaluation | null;
}

export interface TestQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  marks: number;
}

export interface StudentTestItem {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  departmentCode: string;
  semester: number;
  sectionCode: string | null;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  totalMarks: number;
  questionCount: number;
  lecturerName: string;
  status: 'upcoming' | 'open' | 'in_progress' | 'completed' | 'closed';
  attempt?: {
    id: string;
    startedAt: string;
    submittedAt: string | null;
    answers: Record<string, number>;
    score: number | null;
    percentage: number | null;
  } | null;
  questions?: Array<Omit<TestQuestion, 'correctIndex'> & { correctIndex?: number }>;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  scope: 'college' | 'department' | 'class';
  departmentCode?: string | null;
  semester?: number | null;
  sectionCode?: string | null;
  subjectCode?: string | null;
  authorName: string;
  authorRole: UserRole;
  pinned: boolean;
  createdAt: string;
}

export interface DoubtReply {
  id: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  createdAt: string;
}

export interface DoubtItem {
  id: string;
  studentId: string;
  studentName: string;
  studentUsn: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  unit: string;
  title: string;
  question: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  replies: DoubtReply[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: 'exam' | 'deadline' | 'seminar' | 'holiday' | 'general';
  startsAt: string;
  endsAt: string;
  location: string;
  description: string;
  departmentCode: string | null;
  semester: number | null;
}

export interface PasswordResetRequest {
  id: string;
  role: 'student' | 'lecturer';
  loginId: string;
  fullName: string;
  reason: string;
  status: 'pending' | 'issued' | 'rejected';
  requestedAt: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  notes?: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorRole: string;
  actorLoginId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}
