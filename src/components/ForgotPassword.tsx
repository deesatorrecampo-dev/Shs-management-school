import React, { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { Modal } from './Modal';

// The reset link opens the site signed in; remember that even if this fires before React mounts.
let recovering = window.location.hash.includes('type=recovery');
const listeners = new Set<() => void>();
supabase?.auth.onAuthStateChange((event) => {
  if (event !== 'PASSWORD_RECOVERY') return;
  recovering = true;
  listeners.forEach((f) => f());
});

const field = 'w-full rounded-xl border border-[#cfdceb] px-3 py-2.5 text-base';
const primary = 'gp-btn-navy w-full rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60';

export const ForgotPassword: React.FC<{ kind: 'learner' | 'staff'; typed?: string }> = ({ kind, typed = '' }) => {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const send = async () => {
    if (!supabase) return setMessage('Cloud sign-in is not set up.');
    const to = email.trim().toLowerCase();
    if (!to.includes('@')) return setMessage('Enter your email address.');
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(to, { redirectTo: window.location.origin });
    setBusy(false);
    setMessage(error ? `Not sent: ${error.message}` : 'If that email has an account, a reset link was sent. Check Inbox and Spam.');
  };

  return (
    <>
      <div className="text-right">
        <button type="button" onClick={() => { setEmail(typed.includes('@') ? typed : ''); setMessage(''); setOpen(true); }} className="text-xs font-bold text-[#14308f] hover:underline">
          Forgot password?
        </button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Forgot password">
        <div className="space-y-4 text-sm text-[#0f2748]">
          {kind === 'learner' ? (
            <p>Ask your <b>section adviser</b> for your login slip. For your safety, learner and parent passwords cannot be reset from this page.</p>
          ) : (
            <>
              <p><b>Signing in with a username</b> (your surname)? Ask the <b>School Admin</b> to show or reset your password.</p>
              <div className="space-y-2 border-t border-[#e3eaf4] pt-4">
                <p><b>Signing in with an email?</b> We will send you a reset link.</p>
                {/* Not a form: this sits inside the sign-in form */}
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void send(); } }} placeholder="Email address" autoComplete="email" className={field} />
                <button type="button" disabled={busy} onClick={() => void send()} className={primary}>{busy ? 'Sending…' : 'Send reset link'}</button>
                {message && <p role="status" className="text-xs font-semibold text-[#5a6a86]">{message}</p>}
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
};

export const ResetPasswordPrompt: React.FC = () => {
  const [open, setOpen] = useState(recovering);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const show = () => setOpen(true);
    listeners.add(show);
    if (recovering) show();
    return () => { listeners.delete(show); };
  }, []);

  const save = async () => {
    if (!supabase) return;
    if (password.length < 6) return setMessage('Use at least 6 characters.');
    if (password !== again) return setMessage('The two passwords do not match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMessage(`Not saved: ${error.message}`);
    recovering = false;
    setMessage('Password changed.');
    window.setTimeout(() => setOpen(false), 1500);
  };

  return (
    <Modal open={open} onClose={() => { recovering = false; setOpen(false); }} title="Set a new password">
      <div className="space-y-3">
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" autoComplete="new-password" className={field} />
        <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="Repeat new password" autoComplete="new-password" className={field} />
        <button type="button" disabled={busy} onClick={() => void save()} className={primary}>{busy ? 'Saving…' : 'Save password'}</button>
        {message && <p role="status" className="text-sm font-semibold text-[#5a6a86]">{message}</p>}
      </div>
    </Modal>
  );
};
