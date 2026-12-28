import React, { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../supabase';
import type { Teacher } from '../types/school';

export const FacultyLoginControls: React.FC<{ teacher: Teacher }> = ({ teacher }) => {
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [login, setLogin] = useState<{ code: string; password: string } | null>(null);
  const [message, setMessage] = useState('');

  const run = async (action: 'generate' | 'remove' | 'view') => {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase.functions.invoke('faculty-accounts', {
      body: { action, teacher },
    });
    setBusy(false);
    if (error) {
      const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
      setMessage(detail?.error ?? error.message);
      return;
    }
    setLogin(action === 'remove' ? null : data);
    if (action === 'remove') setMessage('Login removed.');
  };

  const toggle = async () => {
    if (!login) await run('view');
    setShow(!show || !login);
  };
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => setMessage('Copied.'));
  const icon = 'rounded-md p-1 text-[#14308f] hover:bg-[#eef4ff] disabled:opacity-50';

  const button = 'rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1 text-xs font-bold text-[#14308f] disabled:opacity-50';

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} className={button} onClick={() => void run('generate')}>
          {busy ? 'Working…' : 'Generate / Reset'}
        </button>
        <button type="button" disabled={busy} className={button} onClick={() => void run('remove')}>
          Remove
        </button>
      </div>
      <div className="flex items-center gap-1 font-mono text-xs text-[#0f2748]">
        <span>{login && show ? login.code : '••••••'}</span>
        {login && show && <button type="button" className={icon} aria-label="Copy username" onClick={() => copy(login.code)}><Copy className="h-3.5 w-3.5" /></button>}
        <span className="text-[#7888a0]">/</span>
        <span>{login && show ? login.password : '••••••'}</span>
        {login && show && <button type="button" className={icon} aria-label="Copy password" onClick={() => copy(login.password)}><Copy className="h-3.5 w-3.5" /></button>}
        <button type="button" disabled={busy} className={icon} aria-label={show ? 'Hide login' : 'Show login'} onClick={() => void toggle()}>
          {show && login ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {message && <div className="text-xs text-[#5a6a86]">{message}</div>}
    </div>
  );
};

/** Removes the login; returns '' when none is left, else the reason it could not be removed. */
export async function removeFacultyLogin(teacher: Teacher): Promise<string> {
  if (!supabase) return '';
  const { error } = await supabase.functions.invoke('faculty-accounts', {
    body: { action: 'remove', teacher: { ...teacher, employeeId: teacher.employeeId || teacher.id } },
  });
  if (!error) return '';
  const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
  // Having no login yet is fine; any other failure would leave a working login behind.
  return detail?.error === 'This faculty member has no code login.' ? '' : detail?.error ?? error.message;
}

export const DeleteFacultyButton: React.FC<{ teacher: Teacher; blocked: string; onDelete: () => void }> = ({ teacher, blocked, onDelete }) => {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (blocked) return window.alert(blocked);
    if (!window.confirm(`Delete the faculty account of ${teacher.name}? Their login, adviser role and class tags will be removed. This cannot be undone.`)) return;
    setBusy(true);
    const error = await removeFacultyLogin(teacher);
    setBusy(false);
    if (error) return window.alert(`Not deleted: ${error}`);
    onDelete();
  };
  return (
    <button type="button" disabled={busy} onClick={() => void run()} className="mt-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
      {busy ? 'Deleting…' : 'Delete account'}
    </button>
  );
};

// Creates only missing logins; existing passwords are never reset. Downloads a CSV.
export async function createFacultyLogins(teachers: Teacher[], onStatus: (s: string) => void) {
  if (!supabase) return onStatus('Cloud is not set up, so logins were not created.');
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = ['Name,Username,Password'];
  let failed = 0, reason = '';
  for (const [i, teacher] of teachers.entries()) {
    onStatus(`Creating login ${i + 1} of ${teachers.length}…`);
    const { data, error } = await supabase.functions.invoke('faculty-accounts', {
      body: { action: 'ensure', teacher },
    });
    if (error) {
      failed++;
      const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
      reason = detail?.error ?? error.message;
    } else rows.push(`${quote(teacher.name)},${data.code},${data.password}`);
  }
  if (rows.length > 1) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv' }));
    link.download = 'teacher-logins.csv';
    link.click();
  }
  onStatus(`Done: ${rows.length - 1} login(s) in the CSV${failed ? `, ${failed} failed (${reason})` : ''}.`);
}

export const BulkFacultyLogins: React.FC<{ teachers: Teacher[] }> = ({ teachers }) => {
  const [status, setStatus] = useState('');

  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <button type="button" onClick={() => void createFacultyLogins(teachers, setStatus)} className="rounded-lg bg-[#14308f] px-3 py-2 text-xs font-bold text-white">
        Create all logins (CSV)
      </button>
      <span className="text-xs text-[#5a6a86]">{status}</span>
    </div>
  );
};

export const ChangePasswordButton: React.FC = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    void supabase?.auth.getUser().then(({ data }) => setShow(!!data.user?.email?.endsWith('@faculty.lnhs.local')));
  }, []);
  const run = async () => {
    if (!supabase) return;
    const password = window.prompt('New password (at least 6 characters)');
    if (!password) return;
    const { error } = await supabase.functions.invoke('faculty-accounts', { body: { action: 'change', password } });
    window.alert(error ? 'Password was not changed. Use at least 6 characters and a username login.' : 'Password changed.');
  };
  if (!show) return null;
  return (
    <button type="button" onClick={() => void run()} className="gp-btn-line rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap">
      Change password
    </button>
  );
};
