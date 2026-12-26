import React, { useState } from 'react';
import { supabase } from '../supabase';
import type { Teacher } from '../types/school';

export const FacultyLoginControls: React.FC<{ teacher: Teacher }> = ({ teacher }) => {
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState<{ code: string; password: string } | null>(null);
  const [message, setMessage] = useState('');

  const run = async (action: 'generate' | 'remove') => {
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
    setLogin(action === 'generate' ? data : null);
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
      </div>
      {login && (
        <div className="font-mono text-xs text-[#0f2748]">
          Code: {login.code}
          <br />
          Password: {login.password}
          <br />
          <span className="font-sans text-[#5a6a86]">Copy now. It is shown only once.</span>
        </div>
      )}
      {message && <div className="text-xs text-[#5a6a86]">{message}</div>}
    </div>
  );
};
