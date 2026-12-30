import React, { useEffect, useState } from 'react';
import { ForgotPassword } from './ForgotPassword';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Lock,
  UserCheck,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { SchoolSeals } from './SchoolSeals';
import { supabase } from '../supabase';
import { getPhilippineTimeInfo } from '../utils/grading';
import buildingBg from '../assets/images/lnhs_school_building_1797933889434.jpg';

type LoginRole = 'learner' | 'teacher';

const REMEMBER_LEARNER_KEY = 'gp_remember_learner_code';
const REMEMBER_TEACHER_KEY = 'gp_remember_teacher_code';

export const LoginView: React.FC = () => {
  const { state, signInLearnerWithPin, signInStaffWithEmail, registerStaffWithEmail } = useSchool();
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffMode, setStaffMode] = useState<'signin' | 'register'>('signin');
  const [staffFullName, setStaffFullName] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const [step, setStep] = useState<'welcome' | 'login'>('welcome');
  const [role, setRole] = useState<LoginRole>('learner');
  const [now, setNow] = useState(() => new Date());

  // Learner form state
  const [lrn, setLrn] = useState<string>(() => {
    try {
      return localStorage.getItem(REMEMBER_LEARNER_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rememberLearner, setRememberLearner] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_LEARNER_KEY));
    } catch {
      return true;
    }
  });
  const [learnerAudience, setLearnerAudience] = useState<'student' | 'parent'>('student');
  const [learnerHelpOpen, setLearnerHelpOpen] = useState(false);

  // Teacher form state
  const [teacherCode, setTeacherCode] = useState<string>(() => {
    try {
      return localStorage.getItem(REMEMBER_TEACHER_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberTeacher, setRememberTeacher] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_TEACHER_KEY));
    } catch {
      return true;
    }
  });
  const [teacherHelpOpen, setTeacherHelpOpen] = useState(false);

  const [error, setError] = useState('');
  const [learnerBusy, setLearnerBusy] = useState(false);

  // Wake the sign-in service early so the first login is not slowed by a cold start.
  useEffect(() => {
    void supabase?.functions.invoke('learner-portal', { body: {} });
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ph = getPhilippineTimeInfo(now);

  // Smart paste for learners copying "Username: andrea.alc21 Password: DUT26A" from adviser slip
  const handleLearnerCodeChange = (raw: string) => {
    setError('');
    const userMatch = raw.match(/(?:USER(?:NAME)?|LRN)\s*[:=\-]?\s*([A-Za-z0-9._-]{4,30})/i);
    const pinMatch = raw.match(/(?:PASS(?:WORD)?|PIN|CODE)\s*[:=\-]?\s*([A-Za-z0-9]{4,10})/i);
    if (pinMatch && userMatch) {
      setLrn(userMatch[1]);
      setPin(pinMatch[1].toUpperCase());
      return;
    }
    setLrn(raw);
  };

  const handleLearnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (learnerBusy) return;
    setLearnerBusy(true);
    const res = await signInLearnerWithPin(lrn, pin, learnerAudience).finally(() => setLearnerBusy(false));
    if (!res.ok) {
      setError(res.error ?? 'Sign-in failed.');
      return;
    }
    try {
      if (rememberLearner) {
        localStorage.setItem(REMEMBER_LEARNER_KEY, lrn.trim());
      } else {
        localStorage.removeItem(REMEMBER_LEARNER_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setStaffBusy(true);
    try {
      if (staffMode === 'register') {
        const res = await registerStaffWithEmail(teacherCode, password, staffFullName);
        if (!res.ok) {
          setError(res.error ?? 'Registration failed.');
          return;
        }
        if (res.needsConfirmation) {
          setInfoMsg('Account created! Please check your email to confirm, then sign in.');
          setStaffMode('signin');
        }
      } else {
        const res = await signInStaffWithEmail(teacherCode, password);
        if (!res.ok) {
          setError(res.error ?? 'Sign-in failed.');
          return;
        }
      }
      try {
        if (rememberTeacher) {
          localStorage.setItem(REMEMBER_TEACHER_KEY, teacherCode.trim());
        } else {
          localStorage.removeItem(REMEMBER_TEACHER_KEY);
        }
      } catch {
        // ignore storage errors
      }
    } finally {
      setStaffBusy(false);
    }
  };

  const switchRole = (next: LoginRole) => {
    setRole(next);
    setError('');
    setInfoMsg('');
  };

  // STEP 1: Official Welcome Splash (exact match to Lapasan National High School screenshot)
  if (step === 'welcome') {
    return (
      <div
        className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-[#122033] bg-cover bg-center px-6 py-6 text-center text-white"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(16, 26, 38, 0.72) 0%, rgba(14, 24, 36, 0.62) 50%, rgba(10, 18, 29, 0.84) 100%), url(${buildingBg})`,
        }}
      >
        <div className="relative z-10 flex w-full max-w-4xl flex-col items-center">
          <SchoolSeals order="welcome" size="lg" onDark className="mb-6 scale-90 sm:scale-100" />

          <div className="text-xs font-extrabold tracking-[0.22em] uppercase text-[#e6c45c] drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] sm:text-xs">
            Assessment &amp; Student Record System
          </div>

          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_26px_rgba(0,0,0,0.5)] sm:text-5xl lg:text-[56px] lg:leading-[1.06]">
            {state.meta.name}
          </h1>

          <p className="mt-2.5 text-sm font-medium text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.4)] sm:text-base">
            Senior High School · S.Y. {state.meta.schoolYear}
          </p>

          <div className="mt-4 inline-flex items-center justify-center rounded-full border border-white/35 bg-black/15 px-5 py-1.5 text-xs font-semibold text-[#f3df96] backdrop-blur-[2px] sm:text-sm">
            {ph.dateLabel}
          </div>

          <div className="mt-6 rounded-[22px] bg-black/30 p-1.5 backdrop-blur-[2px]">
            <button
              type="button"
              onClick={() => setStep('login')}
              className="inline-flex items-center gap-2.5 gp-depth rounded-full bg-gradient-to-b from-[#f3d46d] to-[#e4b946] px-8 py-3.5 text-sm font-extrabold tracking-tight text-[#101c2d] hover:brightness-105 sm:text-base"
            >
              Enter the system
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          <footer className="mt-7 text-xs font-medium text-white/80 drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)] sm:text-xs">
            Department of Education · {state.meta.region} · Division of {state.meta.division}
          </footer>
        </div>
      </div>
    );
  }

  // STEP 2: Production Sign-In Card (zero prototype/demo accounts)

  return (
    <div
      className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-y-auto bg-[#122033] bg-cover bg-center px-4 py-4 sm:px-6"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(16, 26, 38, 0.78) 0%, rgba(14, 24, 36, 0.70) 50%, rgba(10, 18, 29, 0.88) 100%), url(${buildingBg})`,
      }}
    >
      <div className="relative z-10 w-full max-w-[460px]">
        {/* Back link */}
        <button
          type="button"
          onClick={() => setStep('welcome')}
          className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-blue-100 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to welcome
        </button>

        {/* Frosted Elevated Sign-In Card */}
        <div className="overflow-hidden rounded-[22px] border border-white/80 bg-white/[0.97] shadow-[0_26px_65px_rgba(4,14,34,0.5)] backdrop-blur-xl">
          {/* Card Header */}
          <div className="border-b border-[#e3eaf4] bg-gradient-to-b from-[#f8fbff] to-white px-6 pt-4 pb-3.5 text-center">
            <SchoolSeals order="header" size="sm" className="justify-center" />
            <div className="mt-2 font-display text-lg font-extrabold tracking-tight text-[#14308f]">
              GRADE POINT
            </div>
            <div className="text-xs font-semibold italic text-[#5a6a86]">
              By Deesa M. Torrecampo
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#0f2748]">
              {state.meta.name} · S.Y. {state.meta.schoolYear}
            </div>
            <div className="mt-1.5 text-[13px] font-medium text-[#5a6a86]">
              {ph.greeting}. Sign in with your <strong className="text-[#0f2748]">Learner</strong> or{' '}
              <strong className="text-[#0f2748]">Teacher</strong> account.
            </div>
          </div>

          <div className="px-5 pt-4 pb-5 sm:px-6">
            {/* STRICT 2-ROLE SWITCH: Learner | Teacher ONLY */}
            <div
              role="tablist"
              aria-label="Sign in role"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#d9e3f0] bg-[#eef3fa] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === 'learner'}
                onClick={() => switchRole('learner')}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-extrabold transition-all ${
                  role === 'learner'
                    ? 'bg-gradient-to-b from-[#f9e496] to-[#d9a21b] text-[#0f2748] shadow-[0_3px_0_#a9780e,0_6px_14px_rgba(217,162,27,0.28)]'
                    : 'text-[#4d6282] hover:text-[#0f2748]'
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                Learner
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={role === 'teacher'}
                onClick={() => switchRole('teacher')}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-extrabold transition-all ${
                  role === 'teacher'
                    ? 'bg-gradient-to-b from-[#234a82] to-[#0f2748] text-white shadow-[0_3px_0_#07162d,0_6px_14px_rgba(15,39,72,0.25)]'
                    : 'text-[#4d6282] hover:text-[#0f2748]'
                }`}
              >
                <BookOpenCheck className="h-4 w-4" />
                Teacher
              </button>
            </div>

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                {error}
              </div>
            )}

            {/* LEARNER LOGIN FORM */}
            {role === 'learner' && (
              <form onSubmit={handleLearnerSubmit} className="mt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#4d6282]">Viewing as</span>
                  <div className="inline-flex rounded-full border border-[#d9e3f0] bg-[#f4f6fa] p-0.5">
                    <button
                      type="button"
                      onClick={() => setLearnerAudience('student')}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                        learnerAudience === 'student'
                          ? 'bg-[#0f2748] text-white'
                          : 'text-[#5a6a86] hover:text-[#0f2748]'
                      }`}
                    >
                      Student
                    </button>
                    <button
                      type="button"
                      onClick={() => setLearnerAudience('parent')}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                        learnerAudience === 'parent'
                          ? 'bg-[#0f2748] text-white'
                          : 'text-[#5a6a86] hover:text-[#0f2748]'
                      }`}
                    >
                      Parent / Guardian
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="learner-lrn"
                    className="mb-1.5 block text-xs font-bold text-[#14305a]"
                  >
                    Portal Username
                  </label>
                  <input
                    id="learner-lrn"
                    type="text"
                    value={lrn}
                    onChange={(e) => handleLearnerCodeChange(e.target.value)}
                    placeholder="Username or LRN"
                    autoComplete="username"
                    className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] px-3.5 py-2.5 font-mono text-base font-semibold text-[#0f2748] placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#14308f] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#14308f]/10"
                  />
                  <p className="mt-1 text-xs text-[#5a6a86]">
                    Enter the username issued by your adviser, or your LRN.
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="learner-pin"
                      className="text-xs font-bold text-[#14305a]"
                    >
                      Password
                    </label>
                    <span className="font-mono text-xs font-semibold text-[#5a6a86] tabular-nums">
                      {pin.length}/6
                    </span>
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#73849f]" />
                    <input
                      id="learner-pin"
                      type={showPin ? 'text' : 'password'}
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value.toUpperCase());
                        setError('');
                      }}
                      placeholder="Enter your password"
                      maxLength={10}
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] py-2.5 pr-11 pl-10 font-mono text-base font-bold tracking-[0.14em] uppercase text-[#0f2748] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:border-[#14308f] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#14308f]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#5a6a86] hover:bg-[#eef3fa] hover:text-[#0f2748]"
                    >
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#4d6282] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberLearner}
                    onChange={(e) => setRememberLearner(e.target.checked)}
                    className="h-4 w-4 rounded border-[#cfdceb] text-[#14308f] focus:ring-[#14308f]/30"
                  />
                  Remember my username on this device
                </label>

                <ForgotPassword kind="learner" />

                <button
                  type="submit"
                  disabled={learnerBusy}
                  className="gp-depth bg-gradient-to-b from-[#f3d46d] to-[#dcab2e] text-[#0f2748] flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-base font-bold"
                >
                  {learnerBusy ? 'Signing in…' : `Sign in as ${learnerAudience === 'parent' ? 'Parent' : 'Learner'}`}
                  <ArrowRight className="h-4 w-4" />
                </button>

                {/* Collapsible Help (no demo accounts) */}
                <div className="rounded-2xl border border-[#e3eaf4] bg-[#f7f9fd]">
                  <button
                    type="button"
                    onClick={() => setLearnerHelpOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-bold text-[#14308f]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Need help signing in?
                    </span>
                    {learnerHelpOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {learnerHelpOpen && (
                    <div className="border-t border-[#e3eaf4] px-4 py-3 text-xs text-[#4d6282]">
                      Ask your section adviser for your official portal username and password slip.
                      You can also paste the full slip text directly into the username field.
                    </div>
                  )}
                </div>
              </form>
            )}

            {/* TEACHER / ADMIN LOGIN FORM (Email & Password via Supabase Auth) */}
            {role === 'teacher' && (
              <div className="mt-3.5 space-y-3.5">
                {infoMsg && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    {infoMsg}
                  </div>
                )}

                <form onSubmit={handleTeacherSubmit} className="space-y-3">
                  {staffMode === 'register' && (
                    <div>
                      <label
                        htmlFor="staff-fullname"
                        className="mb-1.5 block text-xs font-bold text-[#14305a]"
                      >
                        Full Name
                      </label>
                      <input
                        id="staff-fullname"
                        type="text"
                        value={staffFullName}
                        onChange={(e) => {
                          setStaffFullName(e.target.value);
                          setError('');
                        }}
                        placeholder="e.g., Deesa M. Torrecampo"
                        autoComplete="name"
                        className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] px-3.5 py-2.5 text-base font-semibold text-[#0f2748] placeholder:font-normal placeholder:text-slate-400 focus:border-[#14308f] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#14308f]/10"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="teacher-code"
                      className="mb-1.5 block text-xs font-bold text-[#14305a]"
                    >
                      School Admin / Faculty Email
                    </label>
                    <div className="relative">
                      <UserCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#73849f]" />
                      <input
                        id="teacher-code"
                        type="text"
                        value={teacherCode}
                        onChange={(e) => {
                          setTeacherCode(e.target.value);
                          setError('');
                        }}
                        placeholder="Faculty code or email"
                        autoComplete="username"
                        className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] py-2.5 pr-3.5 pl-10 text-base font-semibold text-[#0f2748] placeholder:font-normal placeholder:text-slate-400 focus:border-[#14308f] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#14308f]/10"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="teacher-password"
                      className="mb-1.5 block text-xs font-bold text-[#14305a]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#73849f]" />
                      <input
                        id="teacher-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setError('');
                        }}
                        placeholder={staffMode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                        autoComplete={staffMode === 'register' ? 'new-password' : 'current-password'}
                        className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] py-2.5 pr-11 pl-10 text-base font-semibold text-[#0f2748] placeholder:font-normal placeholder:text-slate-400 focus:border-[#14308f] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#14308f]/10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#5a6a86] hover:bg-[#eef3fa] hover:text-[#0f2748]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {staffMode === 'signin' && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4d6282] select-none">
                      <input
                        type="checkbox"
                        checked={rememberTeacher}
                        onChange={(e) => setRememberTeacher(e.target.checked)}
                        className="h-4 w-4 rounded border-[#cfdceb] text-[#14308f] focus:ring-[#14308f]/30"
                      />
                      Remember my email on this device
                    </label>
                  )}

                  {staffMode === 'signin' && <ForgotPassword kind="staff" typed={teacherCode} />}

                  <button
                    type="submit"
                    disabled={staffBusy}
                    className="gp-depth bg-gradient-to-b from-[#234a82] to-[#14305a] text-white flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-base font-bold disabled:opacity-60"
                  >
                    {staffBusy
                      ? 'Please wait...'
                      : staffMode === 'register'
                      ? 'Create Admin / Faculty Account'
                      : 'Sign in'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setStaffMode((m) => (m === 'signin' ? 'register' : 'signin'));
                      setError('');
                      setInfoMsg('');
                    }}
                    className="text-xs font-bold text-[#14308f] hover:underline"
                  >
                    {staffMode === 'signin'
                      ? 'Register an admin or faculty account'
                      : 'Already registered? Back to Sign in'}
                  </button>
                </div>

                {/* Collapsible Help (zero demo credentials) */}
                <div className="rounded-2xl border border-[#e3eaf4] bg-[#f7f9fd]">
                  <button
                    type="button"
                    onClick={() => setTeacherHelpOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-bold text-[#14308f]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <HelpCircle className="h-3.5 w-3.5" />
                      How to access your account
                    </span>
                    {teacherHelpOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {teacherHelpOpen && (
                    <div className="border-t border-[#e3eaf4] px-4 py-3 text-xs leading-relaxed text-[#4d6282]">
                      Sign in with your registered email and password. The configured School Admin
                      email is automatically granted Administrator access. Faculty members must have
                      their email added by the School Admin in the Faculty Directory.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="mt-3 text-center text-xs text-blue-200/75">
          Department of Education · {state.meta.division} · School ID {state.meta.schoolId}
        </p>
      </div>
    </div>
  );
};
