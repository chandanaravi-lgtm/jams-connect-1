import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PrefsProvider } from './context/prefs';
import { AuthProvider, useAuth } from './context/auth';
import type { UserRole } from './shared/types';
import { WelcomePage } from './pages/public/Welcome';
import {
  ForcedPasswordChangePage,
  LecturerSignupPage,
  PendingApprovalPage,
  RoleLoginPage,
  StudentSignupPage,
} from './pages/public/AuthPages';
import { StudentHomePage } from './pages/student/StudentHome';
import { StudentAssignmentsPage } from './pages/student/StudentAssignments';
import { StudentTestsPage } from './pages/student/StudentTests';
import { StudentResourcesPage } from './pages/student/StudentResources';
import {
  StudentAnnouncementsPage,
  StudentCalendarPage,
  StudentDoubtsPage,
  StudentProgressPage,
} from './pages/student/StudentExtras';
import {
  LecturerAnnouncementsPage,
  LecturerAssignmentsPage,
  LecturerCalendarPage,
  LecturerDoubtsPage,
  LecturerHomePage,
  LecturerProgressPage,
  LecturerResourcesPage,
  LecturerTestsPage,
} from './pages/lecturer/LecturerPages';
import {
  AdminAcademicPage,
  AdminAnnouncementsPage,
  AdminAuditPage,
  AdminCalendarPage,
  AdminHomePage,
  AdminLecturersPage,
  AdminPasswordResetsPage,
  AdminStudentsPage,
} from './pages/admin/AdminPages';
import { SettingsPage } from './pages/shared/SettingsPage';

function RequireRole({ role, children }: { role?: UserRole; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-400">
        Loading workspace…
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (user.status === 'pending') return <Navigate to="/pending-approval" replace />;
  if (role && user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<WelcomePage />} />
            <Route path="/login/:role" element={<RoleLoginPage />} />
            <Route path="/signup/student" element={<StudentSignupPage />} />
            <Route path="/signup/lecturer" element={<LecturerSignupPage />} />
            <Route path="/change-password" element={<ForcedPasswordChangePage />} />
            <Route path="/pending-approval" element={<PendingApprovalPage />} />

            {/* Student */}
            <Route path="/student" element={<RequireRole role="student"><StudentHomePage /></RequireRole>} />
            <Route path="/student/assignments" element={<RequireRole role="student"><StudentAssignmentsPage /></RequireRole>} />
            <Route path="/student/tests" element={<RequireRole role="student"><StudentTestsPage /></RequireRole>} />
            <Route path="/student/resources" element={<RequireRole role="student"><StudentResourcesPage /></RequireRole>} />
            <Route path="/student/saved" element={<RequireRole role="student"><StudentResourcesPage savedOnly /></RequireRole>} />
            <Route path="/student/calendar" element={<RequireRole role="student"><StudentCalendarPage /></RequireRole>} />
            <Route path="/student/progress" element={<RequireRole role="student"><StudentProgressPage /></RequireRole>} />
            <Route path="/student/announcements" element={<RequireRole role="student"><StudentAnnouncementsPage /></RequireRole>} />
            <Route path="/student/doubts" element={<RequireRole role="student"><StudentDoubtsPage /></RequireRole>} />

            {/* Lecturer */}
            <Route path="/lecturer" element={<RequireRole role="lecturer"><LecturerHomePage /></RequireRole>} />
            <Route path="/lecturer/resources" element={<RequireRole role="lecturer"><LecturerResourcesPage /></RequireRole>} />
            <Route path="/lecturer/assignments" element={<RequireRole role="lecturer"><LecturerAssignmentsPage /></RequireRole>} />
            <Route path="/lecturer/tests" element={<RequireRole role="lecturer"><LecturerTestsPage /></RequireRole>} />
            <Route path="/lecturer/calendar" element={<RequireRole role="lecturer"><LecturerCalendarPage /></RequireRole>} />
            <Route path="/lecturer/announcements" element={<RequireRole role="lecturer"><LecturerAnnouncementsPage /></RequireRole>} />
            <Route path="/lecturer/doubts" element={<RequireRole role="lecturer"><LecturerDoubtsPage /></RequireRole>} />
            <Route path="/lecturer/progress" element={<RequireRole role="lecturer"><LecturerProgressPage /></RequireRole>} />

            {/* Admin */}
            <Route path="/admin" element={<RequireRole role="admin"><AdminHomePage /></RequireRole>} />
            <Route path="/admin/students" element={<RequireRole role="admin"><AdminStudentsPage /></RequireRole>} />
            <Route path="/admin/lecturers" element={<RequireRole role="admin"><AdminLecturersPage /></RequireRole>} />
            <Route path="/admin/password-resets" element={<RequireRole role="admin"><AdminPasswordResetsPage /></RequireRole>} />
            <Route path="/admin/academic" element={<RequireRole role="admin"><AdminAcademicPage /></RequireRole>} />
            <Route path="/admin/announcements" element={<RequireRole role="admin"><AdminAnnouncementsPage /></RequireRole>} />
            <Route path="/admin/calendar" element={<RequireRole role="admin"><AdminCalendarPage /></RequireRole>} />
            <Route path="/admin/audit" element={<RequireRole role="admin"><AdminAuditPage /></RequireRole>} />

            <Route path="/settings" element={<RequireRole><SettingsPage /></RequireRole>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </PrefsProvider>
  );
}
