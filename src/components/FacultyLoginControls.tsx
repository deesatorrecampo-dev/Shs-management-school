import React, { useEffect, useState } from 'react';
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
        <button type="button" disabled={busy} className={button} onClick={() => void run('view')}>
          View
        </button>
      </div>
      {login && (
        <div className="font-mono text-xs text-[#0f2748]">
          Code: {login.code}
          <br />
          Password: {show ? login.password : '••••••'}{' '}
          <button type="button" className="underline" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>{' '}
          <button type="button" className="underline" onClick={() => void navigator.clipboard.writeText(`${login.code} / ${login.password}`)}>Copy</button>
          <br />
          <span className="font-sans text-[#5a6a86]">You can view this again anytime.</span>
        </div>
      )}
      {message && <div className="text-xs text-[#5a6a86]">{message}</div>}
    </div>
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
