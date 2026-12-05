import { Link, Navigate } from 'react-router-dom';
import { GraduationCap, Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import { useAuth } from '../../context/auth';
import { usePrefs } from '../../context/prefs';

const HERO_IMG = '/src/assets/images/jnnce_campus_library_1796394963550.jpg';

export function WelcomePage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = usePrefs();

  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    if (user.status === 'pending') return <Navigate to="/pending-approval" replace />;
    return <Navigate to={`/${user.role}`} replace />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-900 text-white">
      <img
        src={HERO_IMG}
        alt="JNNCE Campus Central Library at golden hour"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div
        className={`absolute inset-0 ${
          theme === 'dark'
            ? 'bg-gradient-to-b from-slate-950/85 via-slate-950/80 to-slate-950/95'
            : 'bg-gradient-to-b from-slate-950/70 via-slate-900/65 to-slate-950/90'
        }`}
      />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex items-center justify-between gap-4">
          <div className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            JAMS Connect
          </div>
          <button
            type="button"
            onClick={() => toggleTheme(false)}
            aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-lg border border-white/25 bg-slate-900/65 px-3.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-slate-900/85 whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
          </button>
        </header>

        <main className="my-auto py-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-blue-200">
              Jawaharlal Nehru New College of Engineering, Shivamogga
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight text-white text-balance sm:text-5xl">
              Academic workspace for courses, assessments, and campus notices.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-200">
              Sign in with your college role to submit assignments, take timed tests, access unit notes, and stay aligned with department schedules.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/95 p-6 text-slate-900 shadow-lg backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-100">
              <div>
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold">Student</h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Access notes, submit assignments, attempt online tests, and ask subject doubts.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2.5">
                <Link
                  to="/login/student"
                  className="inline-flex min-h-[2.5rem] flex-1 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  Log in
                </Link>
                <Link
                  to="/signup/student"
                  className="inline-flex min-h-[2.5rem] flex-1 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-900 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Sign up
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/95 p-6 text-slate-900 shadow-lg backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-100">
              <div>
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold">Lecturer</h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Publish study material, evaluate submissions, conduct quizzes, and answer doubts.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2.5">
                <Link
                  to="/login/lecturer"
                  className="inline-flex min-h-[2.5rem] flex-1 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  Log in
                </Link>
                <Link
                  to="/signup/lecturer"
                  className="inline-flex min-h-[2.5rem] flex-1 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-900 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Sign up
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/95 p-6 text-slate-900 shadow-lg backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-100">
              <div>
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold">Admin</h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Verify lecturers, manage class enrollments, handle password resets, and oversee schedules.
                </p>
              </div>
              <div className="mt-6 flex items-center">
                <Link
                  to="/login/admin"
                  className="inline-flex min-h-[2.5rem] w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  Log in
                </Link>
              </div>
            </div>
          </div>
        </main>

        <div className="h-4" />
      </div>
    </div>
  );
}
