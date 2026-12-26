import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Database,
  Download,
  KeyRound,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { ChartCustomizerControls, ChartStylePreview } from '../components/ChartCustomizer';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ACCOUNTING_LINKS, ERP_LINKS } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { PRESET_ACCENTS, useTheme } from '../context/ThemeContext';
import { api, extractErrorMessage } from '../services/api';
import { UserPreferences } from '../types';

const ACCENT_LIST = [
  { label: 'Indigo', hex: PRESET_ACCENTS.indigo },
  { label: 'Emerald', hex: PRESET_ACCENTS.emerald },
  { label: 'Violet', hex: PRESET_ACCENTS.violet },
  { label: 'Rose', hex: PRESET_ACCENTS.rose },
  { label: 'Amber', hex: PRESET_ACCENTS.amber },
  { label: 'Cyan', hex: PRESET_ACCENTS.cyan },
];

export const UserSettingsPage: React.FC = () => {
  const { user, erpContext, setUserProfile, logout } = useAuth();
  const { prefs, updatePrefs, resetAppearance } = useTheme();

  const [tab, setTab] = useState<'profile' | 'appearance' | 'workspace'>('profile');

  // Profile Form State
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Preferences Save State
  const [prefMsg, setPrefMsg] = useState('');
  const [prefErr, setPrefErr] = useState('');
  const [savingPref, setSavingPref] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState('');
  const [resetErr, setResetErr] = useState('');
  const [demoStatus, setDemoStatus] = useState({ isPresent: false, recordCount: 0 });
  const [demoAction, setDemoAction] = useState<'idle' | 'adding' | 'removing'>('idle');
  const [demoMsg, setDemoMsg] = useState('');
  const [demoErr, setDemoErr] = useState('');
  const [removeDemoOpen, setRemoveDemoOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      setJobTitle(user.jobTitle || '');
    }
  }, [user]);

  useEffect(() => {
    if (user?.role !== 'ACCOUNTING_ADMIN') return;
    api
      .get('/auth/demo-data/status')
      .then((res) => setDemoStatus(res.data.data))
      .catch((err) => setDemoErr(extractErrorMessage(err)));
  }, [user?.role]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await api.put('/auth/profile', { name, email, phone, jobTitle });
      setUserProfile(res.data.data);
      setProfileMsg('Profile details updated successfully.');
    } catch (err) {
      setProfileErr(extractErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (newPassword !== confirmPassword) {
      setPwErr('New password and confirmation do not match');
      return;
    }
    setSavingPw(true);
    try {
      await api.put('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password changed successfully.');
    } catch (err) {
      setPwErr(extractErrorMessage(err));
    } finally {
      setSavingPw(false);
    }
  };

  const handleSavePreferences = async () => {
    setPrefMsg('');
    setPrefErr('');
    setSavingPref(true);
    try {
      const res = await api.put('/auth/profile', { preferences: prefs });
      setUserProfile(res.data.data);
      setPrefMsg('All appearance and workspace customizations saved to your account.');
    } catch (err) {
      setPrefErr(extractErrorMessage(err));
    } finally {
      setSavingPref(false);
    }
  };

  const handleResetAllData = async () => {
    setResetting(true);
    setResetErr('');
    setResetMsg('');
    try {
      await api.post('/auth/reset-all-data');
      setResetOpen(false);
      logout();
      resetAppearance();
      setResetMsg('All ERP data was reset successfully.');
      window.location.assign('/login');
    } catch (err) {
      setResetErr(extractErrorMessage(err));
      setResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  const handleAddDemoData = async () => {
    setDemoAction('adding');
    setDemoMsg('');
    setDemoErr('');
    try {
      const res = await api.post('/auth/demo-data/add');
      setDemoMsg(res.data.message || 'Demo data added successfully.');
      const statusRes = await api.get('/auth/demo-data/status');
      setDemoStatus(statusRes.data.data);
    } catch (err) {
      setDemoErr(extractErrorMessage(err));
    } finally {
      setDemoAction('idle');
    }
  };

  const handleRemoveDemoData = async () => {
    setDemoAction('removing');
    setDemoMsg('');
    setDemoErr('');
    try {
      const res = await api.delete('/auth/demo-data/remove');
      setRemoveDemoOpen(false);
      setDemoStatus({ isPresent: false, recordCount: 0 });
      setDemoMsg(res.data.message || 'Demo data removed successfully.');
    } catch (err) {
      setRemoveDemoOpen(false);
      setDemoErr(extractErrorMessage(err));
    } finally {
      setDemoAction('idle');
    }
  };

  const toggleModuleVisibility = (path: string) => {
    const current = prefs.hiddenNavPaths || [];
    const next = current.includes(path)
      ? current.filter((p) => p !== path)
      : [...current, path];
    updatePrefs({ hiddenNavPaths: next });
  };

  const exportPreset = () => {
    const blob = new Blob([JSON.stringify(prefs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'erp-customization-preset.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importPreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPrefErr('');
    setPrefMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<UserPreferences>;
      updatePrefs(parsed);
      setPrefMsg('Preset loaded. Click "Save All Customizations" to persist to your account.');
    } catch {
      setPrefErr('Invalid JSON preset file.');
    } finally {
      e.target.value = '';
    }
  };

  const initials =
    user?.name
      ?.split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Settings & Customization</h1>
          <p className="text-sm text-slate-500">
            Customize your profile, theme, colors, typography, layout, branding, and dashboard widgets
          </p>
        </div>
        {tab !== 'profile' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportPreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export Preset
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Import Preset
              <input type="file" accept=".json,application/json" onChange={importPreset} className="hidden" />
            </label>
          </div>
        )}
      </div>

      {/* Module Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'profile'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <User className="h-4 w-4" /> My Profile
        </button>
        <button
          type="button"
          onClick={() => setTab('appearance')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'appearance'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Palette className="h-4 w-4" /> My Appearance
        </button>
        <button
          type="button"
          onClick={() => setTab('workspace')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'workspace'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Sliders className="h-4 w-4" /> Workspace & Modules
        </button>
      </div>

      {tab === 'profile' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-lg font-bold">
                {initials}
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900">{user?.name}</div>
                <div className="text-sm text-slate-500">
                  {user?.jobTitle || 'ERP User'} · {user?.email}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono font-semibold">
                    {user?.role}
                  </span>
                  <span className="text-slate-500">
                    Company: <strong className="text-slate-800">{erpContext?.company?.name}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              <div>
                Branch Scope:{' '}
                <strong className="text-slate-800">
                  {user?.allowedBranchIds?.length
                    ? `${user.allowedBranchIds.length} assigned branch(es)`
                    : 'All company branches'}
                </strong>
              </div>
              <div className="mt-1">
                Active Permissions:{' '}
                <strong className="text-slate-800">{user?.permissions?.length || 0}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
            >
              <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
                <User className="h-4 w-4 text-indigo-600" /> Personal Details
              </h2>

              {profileErr && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {profileErr}
                </div>
              )}
              {profileMsg && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
                  {profileMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Job Title
                  </label>
                  <input
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Financial Controller"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 0100"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
            >
              <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-indigo-600" /> Change Password
              </h2>

              {pwErr && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {pwErr}
                </div>
              )}
              {pwMsg && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
                  {pwMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-3">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-600" /> Assigned Role Permissions ({user?.role})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(user?.permissions || []).map((perm) => (
                <span
                  key={perm}
                  className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-xs"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          {resetMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
              {resetMsg}
            </div>
          )}
          {resetErr && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {resetErr}
            </div>
          )}

          {user?.role === 'ACCOUNTING_ADMIN' && (
            <div className="space-y-4">
              {demoMsg && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
                  {demoMsg}
                </div>
              )}
              {demoErr && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                  {demoErr}
                </div>
              )}

              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
                      <Database className="h-4 w-4" /> Demo Data
                    </h2>
                    <p className="mt-1 text-xs text-indigo-700">
                      Add sample customers, suppliers, inventory, journals, invoices, bills, expenses, and assets.
                    </p>
                    {demoStatus.isPresent && (
                      <p className="mt-1 text-xs font-semibold text-indigo-800">
                        Demo data is present ({demoStatus.recordCount} matching records).
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAddDemoData}
                      disabled={demoAction !== 'idle'}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      <Database className="h-4 w-4" />
                      {demoAction === 'adding' ? 'Adding...' : 'Add Demo Data'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoveDemoOpen(true)}
                      disabled={demoAction !== 'idle'}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove Demo Data
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50 p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-rose-800 flex items-center gap-2">
                      <Trash2 className="h-4 w-4" /> Reset All Data
                    </h2>
                    <p className="mt-1 text-xs text-rose-700">
                      Permanently removes all ERP records and restores the default seeded data.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResetOpen(true)}
                    disabled={resetting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    {resetting ? 'Resetting...' : 'Reset All Data'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {tab === 'appearance' && (
        <div className="space-y-6">
          {prefErr && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {prefErr}
            </div>
          )}
          {prefMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
              {prefMsg}
            </div>
          )}

          {/* Theme Mode */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <Monitor className="h-4 w-4 text-indigo-600" /> Interface Theme
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => updatePrefs({ theme: 'light' })}
                className={`rounded-xl border-2 p-4 text-left transition ${
                  prefs.theme === 'light'
                    ? 'border-indigo-600 bg-indigo-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Sun className="h-5 w-5 text-amber-500" /> Light Theme
                  </div>
                  {prefs.theme === 'light' && <Check className="h-4 w-4 text-indigo-600" />}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Bright crisp surfaces optimized for daytime office environments.
                </p>
              </button>

              <button
                type="button"
                onClick={() => updatePrefs({ theme: 'dark' })}
                className={`rounded-xl border-2 p-4 text-left transition ${
                  prefs.theme === 'dark'
                    ? 'border-indigo-600 bg-indigo-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Moon className="h-5 w-5 text-indigo-500" /> Dark Theme
                  </div>
                  {prefs.theme === 'dark' && <Check className="h-4 w-4 text-indigo-600" />}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Low-glare slate surfaces tailored for extended evening analysis.
                </p>
              </button>
            </div>
          </div>

          {/* Accent Color + Custom Hex Picker */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <Palette className="h-4 w-4 text-indigo-600" /> Accent Color (Presets & Custom Hex)
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              {ACCENT_LIST.map((opt) => (
                <button
                  key={opt.hex}
                  type="button"
                  onClick={() => updatePrefs({ accentColor: opt.hex })}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border-2 text-xs font-semibold transition ${
                    prefs.accentColor.toLowerCase() === opt.hex
                      ? 'border-indigo-600 bg-indigo-50 text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: opt.hex }} />
                  <span>{opt.label}</span>
                </button>
              ))}

              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <input
                  type="color"
                  value={prefs.accentColor}
                  onChange={(e) => updatePrefs({ accentColor: e.target.value })}
                  title="Pick any custom hex color"
                  className="h-9 w-11 rounded cursor-pointer border border-slate-300 p-0.5"
                />
                <input
                  type="text"
                  value={prefs.accentColor}
                  onChange={(e) => updatePrefs({ accentColor: e.target.value })}
                  placeholder="#4f46e5"
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Typography, Density, Shape & Card Style */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-indigo-600" /> Typography, Density & Surface Style
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Font Family
                </label>
                <select
                  value={prefs.fontFamily}
                  onChange={(e) =>
                    updatePrefs({ fontFamily: e.target.value as UserPreferences['fontFamily'] })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="inter">Inter (Default)</option>
                  <option value="system">System UI</option>
                  <option value="mono">Monospace (Ledger)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  UI & Table Density
                </label>
                <select
                  value={prefs.density}
                  onChange={(e) =>
                    updatePrefs({ density: e.target.value as UserPreferences['density'] })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="compact">Compact (High Density)</option>
                  <option value="comfortable">Comfortable (Default)</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Corner Radius
                </label>
                <select
                  value={prefs.borderRadius}
                  onChange={(e) =>
                    updatePrefs({
                      borderRadius: e.target.value as UserPreferences['borderRadius'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="sharp">Sharp (4px)</option>
                  <option value="rounded">Rounded (12px)</option>
                  <option value="pill">Soft Pill (18px)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Card Surface Style
                </label>
                <select
                  value={prefs.cardStyle}
                  onChange={(e) =>
                    updatePrefs({ cardStyle: e.target.value as UserPreferences['cardStyle'] })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="bordered">Bordered (Default)</option>
                  <option value="elevated">Elevated (Soft Shadow)</option>
                  <option value="flat">Flat</option>
                </select>
              </div>
            </div>
          </div>

          {/* Sidebar Customization */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <PanelLeft className="h-4 w-4 text-indigo-600" /> Sidebar Theme & Layout
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Sidebar Color Style
                </label>
                <select
                  value={prefs.sidebarStyle}
                  onChange={(e) =>
                    updatePrefs({
                      sidebarStyle: e.target.value as UserPreferences['sidebarStyle'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="match">Match Active Theme (Light / Dark)</option>
                  <option value="dark">Always Dark Sidebar</option>
                  <option value="light">Always Light Sidebar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Sidebar Width
                </label>
                <select
                  value={prefs.compactSidebar ? 'compact' : 'expanded'}
                  onChange={(e) => updatePrefs({ compactSidebar: e.target.value === 'compact' })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="expanded">Expanded Navigation (256px)</option>
                  <option value="compact">Compact Icon Rail (80px)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Chart Design & Color Configuration */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
                <Palette className="h-4 w-4 text-indigo-600" /> Chart Design & Color Palette
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Configure bar shapes, wave curves, gradients, gridlines, and color palettes across Overview and Financial Reports.
              </p>
            </div>
            <ChartCustomizerControls />
            <ChartStylePreview currency={erpContext?.company?.baseCurrency || 'USD'} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetAppearance}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" /> Reset Defaults
            </button>
            <button
              type="button"
              disabled={savingPref}
              onClick={handleSavePreferences}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingPref ? 'Saving...' : 'Save All Customizations'}
            </button>
          </div>

        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all ERP data?"
        message="This permanently deletes companies, branches, accounts, journals, users, and other ERP records. The default demo users and master data will be restored."
        confirmLabel={resetting ? 'Resetting...' : 'Reset Everything'}
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={handleResetAllData}
      />

      <ConfirmDialog
        open={removeDemoOpen}
        title="Remove demo data?"
        message="This removes only demo customers, suppliers, inventory, journals, invoices, bills, expenses, assets, and demo users. Your own real ERP records will be kept."
        confirmLabel={demoAction === 'removing' ? 'Removing...' : 'Remove Demo Data'}
        danger
        onCancel={() => setRemoveDemoOpen(false)}
        onConfirm={handleRemoveDemoData}
      />

      {tab === 'workspace' && (
        <div className="space-y-6">
          {prefErr && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {prefErr}
            </div>
          )}
          {prefMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
              {prefMsg}
            </div>
          )}

          {/* Brand Identity */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-600" /> Workspace Branding
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Application Name
                </label>
                <input
                  value={prefs.brandTitle}
                  onChange={(e) => updatePrefs({ brandTitle: e.target.value })}
                  maxLength={40}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tagline / Subtitle
                </label>
                <input
                  value={prefs.brandSubtitle}
                  onChange={(e) => updatePrefs({ brandSubtitle: e.target.value })}
                  maxLength={60}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Logo Monogram (1–3 chars)
                </label>
                <input
                  value={prefs.brandMark}
                  onChange={(e) => updatePrefs({ brandMark: e.target.value.toUpperCase() })}
                  maxLength={3}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase font-mono"
                />
              </div>
            </div>
          </div>

          {/* Sidebar Navigation Module Toggles */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-indigo-600" /> Visible Sidebar Modules
            </h2>
            <p className="text-xs text-slate-500">
              Show or hide accounting and ERP modules in your navigation bar to match your workflow.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-sm">
              {[...ACCOUNTING_LINKS, ...ERP_LINKS].map((item) => {
                const visible = !(prefs.hiddenNavPaths || []).includes(item.to);
                return (
                  <label
                    key={item.to}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => toggleModuleVisibility(item.to)}
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Overview Dashboard Widget Visibility */}
          <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-indigo-600" /> Accounting Overview Widgets
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-sm">
              {[
                ['showPrimaryKpis', 'Primary KPIs (Assets, Liab, Equity, Rev, Net)'],
                ['showLiquidBalances', 'Liquid & Subledger Balances (Cash, Bank, AR, AP)'],
                ['showStatusAndQueues', 'Book Status & Workflow Queues'],
                ['showIntegrity', 'Accounting Integrity Checks'],
                ['showRecentJournals', 'Recent Journal Activity Table'],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-700 text-xs">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(
                      prefs.overviewWidgets[key as keyof UserPreferences['overviewWidgets']]
                    )}
                    onChange={(e) =>
                      updatePrefs({
                        overviewWidgets: {
                          ...prefs.overviewWidgets,
                          [key]: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Chart Design & Color Configuration */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold uppercase text-slate-600 flex items-center gap-2">
                <Palette className="h-4 w-4 text-indigo-600" /> Chart Design & Color Palette
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Configure bar shapes, wave curves, gradients, gridlines, and color palettes across Overview and Financial Reports.
              </p>
            </div>
            <ChartCustomizerControls />
            <ChartStylePreview currency={erpContext?.company?.baseCurrency || 'USD'} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetAppearance}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" /> Reset Defaults
            </button>
            <button
              type="button"
              disabled={savingPref}
              onClick={handleSavePreferences}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingPref ? 'Saving...' : 'Save All Customizations'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
