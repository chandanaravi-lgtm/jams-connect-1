import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  Users,
  Bookmark,
  Megaphone,
  X,
} from 'lucide-react';
import { useAuth } from '../context/auth';
import { usePrefs } from '../context/prefs';
import { apiFetch, formatDateTime } from '../lib/api';
import type { NotificationItem, UserRole } from '../shared/types';
import { formatEnrollmentLabel } from '../shared/rules';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV_BY_ROLE: Record<UserRole, NavEntry[]> = {
  student: [
    { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/student/assignments', label: 'Assignments', icon: ClipboardList },
    { to: '/student/tests', label: 'Tests', icon: CheckCircle2 },
    { to: '/student/resources', label: 'Resources', icon: BookOpen },
    { to: '/student/calendar', label: 'Calendar', icon: Calendar },
    { to: '/student/progress', label: 'Progress', icon: TrendingUp },
    { to: '/student/saved', label: 'Saved', icon: Bookmark },
    { to: '/student/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/student/doubts', label: 'Doubts', icon: MessageSquare },
  ],
  lecturer: [
    { to: '/lecturer', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/lecturer/resources', label: 'Resources', icon: BookOpen },
    { to: '/lecturer/assignments', label: 'Assignments', icon: ClipboardList },
    { to: '/lecturer/tests', label: 'Tests', icon: CheckCircle2 },
    { to: '/lecturer/calendar', label: 'Calendar', icon: Calendar },
    { to: '/lecturer/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/lecturer/doubts', label: 'Doubts', icon: MessageSquare },
    { to: '/lecturer/progress', label: 'Class Progress', icon: TrendingUp },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/students', label: 'Students', icon: GraduationCap },
    { to: '/admin/lecturers', label: 'Lecturers', icon: Users },
    { to: '/admin/password-resets', label: 'Password Resets', icon: KeyRound },
    { to: '/admin/academic', label: 'Academic Setup', icon: ShieldCheck },
    { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/admin/calendar', label: 'Calendar', icon: Calendar },
    { to: '/admin/audit', label: 'Audit Logs', icon: FileText },
  ],
};

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, signOut, signingOut } = useAuth();
  const { theme, toggleTheme } = usePrefs();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user?.id || signingOut) return;
    try {
      const res = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/api/v1/notifications');
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore transient polling failure
    }
  }, [user?.id, signingOut]);

  useEffect(() => {
    if (!user?.id || signingOut) return;
    loadNotifications();
    const id = window.setInterval(loadNotifications, 25000);
    return () => window.clearInterval(id);
  }, [user?.id, signingOut, loadNotifications]);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await signOut();
    navigate('/', { replace: true });
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
      loadNotifications();
    } catch {
      // ignore
    }
  };

  const handleNotifClick = async (item: NotificationItem) => {
    try {
      if (!item.read) {
        await apiFetch(`/api/v1/notifications/${item.id}/read`, { method: 'POST' });
      }
    } catch {
      // ignore
    }
    setNotifOpen(false);
    loadNotifications();
    navigate(item.href);
  };

  if (!user) return null;

  const navItems = NAV_BY_ROLE[user.role] || [];
  const subtitle =
    user.role === 'student'
      ? formatEnrollmentLabel(user.enrollment)
      : user.role === 'lecturer'
        ? `${user.lecturerProfile?.departmentCode || 'Faculty'} · ${user.lecturerProfile?.designation || 'Lecturer'}`
        : 'College Administrator';

  const SidebarContent = (
    <div className="flex min-h-full flex-col justify-between p-4">
      <div>
        <Link
          to={`/${user.role}`}
          onClick={() => setDrawerOpen(false)}
          className="mb-6 flex items-center gap-2.5 px-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
            JC
          </span>
          <span className="whitespace-nowrap">JAMS Connect</span>
        </Link>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[2.5rem] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="mb-3 px-2">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <NavLink
          to="/settings"
          onClick={() => setDrawerOpen(false)}
          className={({ isActive }) =>
            `flex min-h-[2.5rem] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80'
            }`
          }
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Settings</span>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="mt-1 flex min-h-[2.75rem] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/30"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
          <div className="sticky top-0 h-screen overflow-y-auto">{SidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
          >
            <aside className="flex h-full w-72 flex-col overflow-hidden border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex shrink-0 items-center justify-end border-b border-slate-200 p-2 lg:hidden dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">{SidebarContent}</div>
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
                  {title}
                </h1>
              </div>
            </div>

            <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
                className="relative inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:px-3 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleTheme(true)}
                aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:px-3 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                aria-label="Sign out"
                className="inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 sm:px-3 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{signingOut ? 'Signing out…' : 'Sign out'}</span>
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg sm:w-96 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No notifications yet.
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotifClick(n)}
                          className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                            n.read
                              ? 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              : 'border-blue-200 bg-blue-50/60 hover:bg-blue-50 dark:border-blue-900/50 dark:bg-blue-950/30'
                          }`}
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.body}</p>
                          <p className="mt-1 font-mono text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          {/* Main Content */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
