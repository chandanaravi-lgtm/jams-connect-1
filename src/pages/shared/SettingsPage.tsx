import React, { useState } from 'react';
import { AppShell } from '../../layouts/AppShell';
import { useAuth } from '../../context/auth';
import { usePrefs } from '../../context/prefs';
import { apiFetch } from '../../lib/api';
import { formatEnrollmentLabel } from '../../shared/rules';
import type { UserSummary } from '../../shared/types';
import { Alert, Button, Card, Field, Input, MetaLine } from '../../components/ui';

export function SettingsPage() {
  const { user, setAuthUser } = useAuth();
  const { theme, textSize, setTheme, setTextSize } = usePrefs();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  if (!user) return null;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setSavingPw(true);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setAuthUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ tone: 'good', text: 'Password updated successfully.' });
    } catch (err: any) {
      setPwMsg({ tone: 'bad', text: err?.message || 'Could not update password.' });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppShell title="Settings & Profile">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">Account Profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Full Name</dt>
              <dd className="font-semibold">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">College ID</dt>
              <dd className="font-mono font-semibold uppercase">{user.loginId}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Role & Affiliation</dt>
              <dd>
                <MetaLine
                  parts={[
                    user.role.toUpperCase(),
                    user.role === 'student'
                      ? formatEnrollmentLabel(user.enrollment)
                      : user.lecturerProfile
                        ? `${user.lecturerProfile.departmentCode} · ${user.lecturerProfile.designation}`
                        : 'College Administrator',
                  ]}
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd>{user.email}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Appearance (This Device)</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Choose Light or Dark theme and preferred reading size.
          </p>
          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-sm font-medium">Theme</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={theme === 'light' ? 'primary' : 'secondary'}
                  onClick={() => setTheme('light', true)}
                >
                  Light
                </Button>
                <Button
                  size="sm"
                  variant={theme === 'dark' ? 'primary' : 'secondary'}
                  onClick={() => setTheme('dark', true)}
                >
                  Dark
                </Button>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Text size</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={textSize === 'normal' ? 'primary' : 'secondary'}
                  onClick={() => setTextSize('normal', true)}
                >
                  Standard
                </Button>
                <Button
                  size="sm"
                  variant={textSize === 'large' ? 'primary' : 'secondary'}
                  onClick={() => setTextSize('large', true)}
                >
                  Large
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="text-base font-semibold">Change Password</h2>
          <form onSubmit={handlePasswordChange} className="mt-4 grid gap-4 sm:grid-cols-3">
            {pwMsg && (
              <div className="sm:col-span-3">
                <Alert tone={pwMsg.tone}>{pwMsg.text}</Alert>
              </div>
            )}
            <Field label="Current Password" required>
              {(p) => <Input {...p} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />}
            </Field>
            <Field label="New Password" required>
              {(p) => <Input {...p} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />}
            </Field>
            <Field label="Confirm Password" required>
              {(p) => <Input {...p} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />}
            </Field>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" loading={savingPw}>
                Update Password
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
