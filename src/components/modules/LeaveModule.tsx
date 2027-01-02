import { leaveSigners, principalName } from '../../utils/signatories';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Printer, Send, Trash2, X } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { LeaveRequest, LeaveStatus } from '../../types/school';
import { DETAIL_CHOICES, LEAVE_TYPES, leaveFormHtml, leaveLabel } from '../../utils/leaveForm';
import { Modal } from '../Modal';
import { MySubstitutions, SubstitutePanel } from '../Substitutes';
import { LeaveCorrectionModal } from '../LeaveCorrection';
import { useOverseenLeaves } from '../LeaveAlerts';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = (s: string) =>
  new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const WELLNESS_MAX = 5; // days per calendar year
const shortName = (full: string) => {
  if (full.includes(',')) return full.split(',')[0].trim();
  const p = full.trim().split(/\s+/).filter((w) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(w));
  return p[p.length - 1] ?? full;
};
const CAL_KEY = [['bg-[#1d4fc4]', 'Selected'], ['bg-[#e8b93a]', 'Reserved'], ['bg-[#d60000]', 'Holiday / Sunday']];
const active = (r: LeaveRequest) => r.status !== 'cancelled' && r.status !== 'disapproved';

const STATUS: Record<LeaveStatus, [string, string]> = {
  pending: ['Still with Grade Leader', 'bg-amber-100 text-amber-800'],
  noted: ['Noted by Grade Leader · now with SHS Coordinator', 'bg-sky-100 text-sky-800'],
  recommended: ['Recommended · waiting for SHS Coordinator approval', 'bg-indigo-100 text-indigo-800'],
  approved: ['Approved by SHS Coordinator', 'bg-emerald-100 text-emerald-800'],
  disapproved: ['Disapproved', 'bg-rose-100 text-rose-800'],
  cancelled: ['Cancelled', 'bg-slate-100 text-slate-600'],
};

const statusText = (r: LeaveRequest) =>
  r.status === 'approved' && r.forwarded ? 'Approved · Forwarded to ADAS for Form 6' :
  r.status === 'approved' && r.approved?.by === 'School Admin' ? 'Approved by School Admin' : STATUS[r.status][0];

// What this person may do next on a request (teacherId null = Admin).
export function nextLeaveActions(
  r: LeaveRequest,
  me: { isAdmin: boolean; teacherId: string | null; gradeLeaderLevel?: string; isShsCoordinator?: boolean }
): { status: LeaveStatus; label: string }[] {
  if (r.correction) return []; // the correction is answered first
  const own = r.teacherId === me.teacherId;
  // The SHS Coordinator is the approver, so she can also act on her own request.
  if (own && !me.isAdmin && !me.isShsCoordinator) return [];
  const head = me.isAdmin || me.isShsCoordinator;
  const no = { status: 'disapproved' as LeaveStatus, label: 'Disapprove' };
  if (r.status === 'pending' && (head || me.gradeLeaderLevel === r.gradeLevel))
    return [{ status: 'noted', label: 'Note' }, ...(head ? [no] : [])];
  if (r.status === 'noted' && head) return [{ status: 'recommended', label: 'Recommend approval' }, no];
  if (r.status === 'recommended' && head) return [{ status: 'approved', label: 'Approve' }, no];
  return [];
}

export const LeaveModule: React.FC<{ teacherId: string | null }> = ({ teacherId }) => {
  const { state, saveLeaveRequest, deleteLeaveRequest, notify, getTeacherName } = useSchool();
  const isAdmin = teacherId === null;
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const me = { isAdmin, teacherId, gradeLeaderLevel: teacher?.gradeLeaderLevel, isShsCoordinator: teacher?.isShsCoordinator };
  const all = state.leaveRequests ?? [];
  const today = iso(new Date());

  const gradeLevels = useMemo(
    () => Array.from(new Set(state.sections.map((s) => s.gradeLevel))).sort(),
    [state.sections]
  );
  const myLevel =
    teacher?.gradeLeaderLevel ??
    state.sections.find((s) => state.assignments.some((a) => a.teacherId === teacherId && a.sectionId === s.id))?.gradeLevel ??
    gradeLevels[0] ??
    'Grade 11';

  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [picked, setPicked] = useState<string[]>([]);
  const [viewDay, setViewDay] = useState('');
  const [type, setType] = useState('wellness');
  const [otherType, setOtherType] = useState('');
  const [level, setLevel] = useState('');
  const [printing, setPrinting] = useState<LeaveRequest | null>(null);
  const [correcting, setCorrecting] = useState<LeaveRequest | null>(null);
  const overseen = useOverseenLeaves(teacherId);
  const gradeLevel = level || myLevel;

  const holidayOn = (day: string) =>
    (state.holidays ?? []).find((h) => h.noClass !== false && day >= h.date && day <= (h.endDate || h.date));
  const onDay = (day: string) => all.filter((r) => active(r) && r.dates.includes(day));
  const clashes = picked
    .map((d) => ({ d, names: onDay(d).filter((r) => r.teacherId !== teacherId).map((r) => getTeacherName(r.teacherId)) }))
    .filter((c) => c.names.length);

  const cells: (string | null)[] = [
    ...Array<null>(month.getDay()).fill(null),
    ...Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, i) =>
      iso(new Date(month.getFullYear(), month.getMonth(), i + 1))
    ),
  ];

  // Wellness days already filed by this teacher in a year (cancelled and disapproved do not count).
  const wellnessUsed = (year: string) =>
    all.filter((r) => r.teacherId === teacherId && r.type === 'wellness' && active(r))
      .flatMap((r) => r.dates).filter((d) => d.startsWith(year)).length;
  const overLimit = (dates: string[]) =>
    Array.from(new Set(dates.map((d) => d.slice(0, 4))))
      .find((y) => wellnessUsed(y) + dates.filter((d) => d.startsWith(y)).length > WELLNESS_MAX);
  const limitMessage = (year: string) => {
    const left = Math.max(0, WELLNESS_MAX - wellnessUsed(year));
    return left
      ? `You only have ${left} Wellness Leave day(s) left for ${year}. Maximum is ${WELLNESS_MAX}.`
      : `You have already consumed your ${WELLNESS_MAX} days of Wellness Leave for ${year}.`;
  };
  const shownYear = String(month.getFullYear());
  const used = wellnessUsed(shownYear);

  const tapDay = (day: string) => {
    setViewDay(day);
    if (isAdmin) return;
    if (picked.includes(day)) return setPicked(picked.filter((d) => d !== day));
    const weekday = new Date(`${day}T12:00:00`).getDay();
    if (weekday === 0 || weekday === 6 || holidayOn(day)) return;
    if (all.some((r) => r.teacherId === teacherId && active(r) && r.dates.includes(day)))
      return notify('You already filed a leave on that date.', 'warning');
    const next = [...picked, day].sort();
    const full = type === 'wellness' && overLimit(next);
    if (full) return window.alert(limitMessage(full));
    setPicked(next);
  };

  const file = () => {
    if (!teacherId || !picked.length) return notify('Tap the dates on the calendar first.', 'warning');
    if (type === 'others' && !otherType.trim()) return notify('Type the kind of leave.', 'warning');
    const full = type === 'wellness' && overLimit(picked);
    if (full) return window.alert(limitMessage(full));
    if (clashes.length && !window.confirm(`Other teachers are already on leave on ${clashes.length} of your date(s). File anyway?`)) return;
    const req: LeaveRequest = {
      id: `lv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      teacherId,
      gradeLevel,
      type,
      otherType: type === 'others' ? otherType.trim() : undefined,
      dates: picked,
      filedAt: new Date().toISOString(),
      status: 'pending',
    };
    saveLeaveRequest(req);
    setPicked([]);
    setPrinting(req);
    notify('Leave scheduled. Fill out the form, then print.');
    if (type === 'wellness') {
      Array.from(new Set(picked.map((d) => d.slice(0, 4))))
        .filter((y) => wellnessUsed(y) + picked.filter((d) => d.startsWith(y)).length >= WELLNESS_MAX)
        .forEach((y) => window.alert(`You have now consumed your ${WELLNESS_MAX} days of Wellness Leave for ${y}.`));
    }
  };

  const act = (r: LeaveRequest, status: LeaveStatus) => {
    if (status === 'disapproved' && !window.confirm('Disapprove this leave?')) return;
    const stamp = { by: isAdmin ? 'School Admin' : getTeacherName(teacherId!), at: new Date().toISOString() };
    saveLeaveRequest({
      ...r,
      status,
      ...(status === 'noted' ? { noted: stamp } : {}),
      ...(status === 'recommended' ? { recommended: stamp } : {}),
      ...(status === 'approved' ? { approved: stamp } : {}),
    });
  };

  const forward = (r: LeaveRequest) => {
    if (!window.confirm('Mark this approved Wellness Leave as forwarded to the ADAS for Form 6?')) return;
    const by = isAdmin ? 'School Admin' : getTeacherName(teacherId!);
    saveLeaveRequest({ ...r, forwarded: { by, at: new Date().toISOString() } });
  };

  const canDecide = (r: LeaveRequest) =>
    isAdmin || Boolean(teacher?.isShsCoordinator) || (r.teacherId !== teacherId && teacher?.gradeLeaderLevel === r.gradeLevel);

  // What is wrong with the corrected dates of a request, or ''.
  const checkDates = (r: LeaveRequest, dates: string[]) => {
    if (dates.some((d) => [0, 6].includes(new Date(`${d}T12:00:00`).getDay()) || holidayOn(d))) return 'Weekends and holidays cannot be filed.';
    if (all.some((x) => x.id !== r.id && x.teacherId === r.teacherId && active(x) && x.dates.some((d) => dates.includes(d))))
      return 'There is already another leave on one of those dates.';
    const over = r.type === 'wellness' && dates.map((d) => d.slice(0, 4)).find((y) =>
      all.filter((x) => x.id !== r.id && x.teacherId === r.teacherId && x.type === 'wellness' && active(x))
        .flatMap((x) => x.dates).concat(dates).filter((d) => d.startsWith(y)).length > WELLNESS_MAX);
    return over ? `This goes over the ${WELLNESS_MAX} Wellness Leave days of ${over}.` : '';
  };

  // Corrected dates start the signatures again.
  const applyCorrection = (r: LeaveRequest) => {
    const c = r.correction!;
    const problem = checkDates(r, c.dates);
    if (problem) return window.alert(problem);
    if (!window.confirm('Apply this correction? The leave goes back for noting and approval.')) return;
    saveLeaveRequest({
      ...r, dates: c.dates, status: 'pending', acknowledged: [], correction: undefined, noted: undefined, recommended: undefined,
      approved: undefined, forwarded: undefined, substitutes: (r.substitutes ?? []).filter((s) => c.dates.includes(s.date)),
    });
  };

  const forAction = all.filter((r) => nextLeaveActions(r, me).length).sort((a, b) => a.dates[0].localeCompare(b.dates[0]));
  const mine = all
    .filter((r) => (isAdmin ? !forAction.includes(r) : r.teacherId === teacherId))
    .sort((a, b) => b.filedAt.localeCompare(a.filedAt));

  const head = state.teachers.find((t) => t.isShsCoordinator)?.name ?? 'SHS Coordinator';
  const tracker = (r: LeaveRequest) => {
    const leader = state.teachers.find((t) => t.gradeLeaderLevel === r.gradeLevel && t.id !== r.teacherId)?.name ?? 'Grade Leader';
    return (
      <ol className="mt-2 grid gap-1.5 sm:grid-cols-3">
        {([['Noted by (Grade Leader)', r.noted, leader], ['Recommending Approval', r.recommended, head], ['Approved', r.approved, head]] as const).map(([label, done, who]) => (
          <li key={label} className={`rounded-xl border px-3 py-2 text-xs ${done ? 'border-emerald-300 bg-emerald-50' : 'border-dashed border-[#cfdceb] bg-white'}`}>
            <div className="font-bold text-[#5a6a86]">{label}</div>
            <div className="font-extrabold text-[#0f2748]">{done?.by ?? who}</div>
            <div className={done ? 'font-bold text-emerald-700' : 'text-[#7888a0]'}>
              {done ? `✓ ${nice(done.at)}` : r.status === 'disapproved' || r.status === 'cancelled' ? '—' : 'Waiting'}
            </div>
          </li>
        ))}
        {r.type === 'wellness' && r.status === 'approved' && (
          <li className={`rounded-xl border px-3 py-2 text-xs ${r.forwarded ? 'border-emerald-300 bg-emerald-50' : 'border-dashed border-amber-400 bg-amber-50'}`}>
            <div className="font-bold text-[#5a6a86]">ADAS · Form 6</div>
            <div className="font-extrabold text-[#0f2748]">{r.forwarded ? `Forwarded by ${r.forwarded.by}` : 'Ready to forward'}</div>
            <div className="font-bold text-emerald-700">{r.forwarded ? `✓ ${nice(r.forwarded.at)}` : ''}</div>
          </li>
        )}
      </ol>
    );
  };

  const remove = (r: LeaveRequest) => {
    if (window.confirm(`Permanently delete this leave of ${getTeacherName(r.teacherId)}? This cannot be undone.`))
      deleteLeaveRequest(r.id);
  };

  const row = (r: LeaveRequest) => (
    <li key={r.id}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-[#f5f8fd] [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold text-[#0f2748]">
              {getTeacherName(r.teacherId)} <span className="font-semibold text-[#5a6a86]">· {r.gradeLevel}</span>
            </div>
            <div className="truncate text-xs text-[#334b6b]">
              {leaveLabel(r.type, r.otherType)} · {nice(r.dates[0])}{r.dates.length > 1 ? ` +${r.dates.length - 1} more` : ''}
            </div>
            <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${STATUS[r.status][1]}`}>{statusText(r)}</span>
          </div>
          <ChevronDown className="h-5 w-5 shrink-0 text-[#14308f] transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-dashed border-[#dce6f5] bg-[#fbfcff] px-5 py-4">
          <div className="text-xs text-[#334b6b]"><strong>{r.dates.length} day(s):</strong> {r.dates.map(nice).join(', ')}</div>
          {/* Signing steps are private: not for Grade Leaders looking at someone else's leave. */}
          {(isAdmin || teacher?.isShsCoordinator || r.teacherId === teacherId) && tracker(r)}
          {r.correction && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <b className="block">Correction requested</b>
              New dates: {r.correction.dates.map(nice).join(', ')}
              <span className="block">{r.correction.note}</span>
              {canDecide(r) && (
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => applyCorrection(r)} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">Apply correction</button>
                  <button type="button" onClick={() => window.confirm('Decline this correction?') && saveLeaveRequest({ ...r, correction: undefined })}
                    className="rounded-full border border-rose-300 px-4 py-2 text-xs font-bold text-rose-700">Decline</button>
                </div>
              )}
            </div>
          )}
          {active(r) && canDecide(r) && <SubstitutePanel request={r} />}
          <div className="flex flex-wrap gap-2">
        {nextLeaveActions(r, me).map((a) => (
          <button key={a.status} type="button" onClick={() => act(r, a.status)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold ${a.status === 'disapproved' ? 'border border-rose-300 text-rose-700' : 'gp-btn-navy'}`}>
            {a.label}
          </button>
        ))}
        {r.type === 'wellness' && r.status === 'approved' && !r.forwarded && (isAdmin || teacher?.isShsCoordinator || r.teacherId === teacherId) && (
          <button type="button" onClick={() => forward(r)} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">
            Forward to ADAS
          </button>
        )}
        {(r.teacherId === teacherId || isAdmin || (teacher?.isShsCoordinator && r.status === 'approved')) && active(r) && (
          <button type="button" onClick={() => setPrinting(r)} className="gp-btn-line inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold">
            <Printer className="h-3.5 w-3.5" /> Form
          </button>
        )}
        {r.teacherId === teacherId && active(r) && (
          <button type="button" onClick={() => setCorrecting(r)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
            {r.correction ? 'Edit correction' : 'Request correction'}
          </button>
        )}
        {r.teacherId === teacherId && active(r) && r.status !== 'approved' && (
          <button type="button" onClick={() => window.confirm('Cancel this leave?') && saveLeaveRequest({ ...r, status: 'cancelled' })}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-rose-700">
            <X className="h-3.5 w-3.5" /> Cancel
          </button>
        )}
        {(r.teacherId === teacherId || isAdmin) && (
          <button type="button" onClick={() => remove(r)}
            className="inline-flex items-center gap-1 rounded-full border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
          </div>
        </div>
      </details>
    </li>
  );

  const field = 'w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2.5 text-sm font-semibold text-[#0f2748]';

  return (
    <div className="gp-scheduler space-y-4">
      <header className="gp-card flex items-center justify-between gap-3 border-t-4 border-t-[#14305a] bg-white px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-extrabold text-[#0f2748] sm:text-xl">Leave Scheduler</h1>
          <p className="text-xs text-[#5a6a86]">Pick dates, see who is already out, file, then print Form 6.</p>
        </div>
        <CalendarDays aria-hidden className="h-6 w-6 shrink-0 text-[#c8952c]" />
      </header>

      {teacherId && <MySubstitutions teacherId={teacherId} />}

      {forAction.length > 0 && (
        <section className="gp-card overflow-hidden border-2 border-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,.25)]">
          <h2 className="flex items-center gap-2 bg-amber-100 px-5 py-3 text-sm font-extrabold uppercase text-amber-900">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" /> For your approval · {forAction.length}
          </h2>
          <ul className="divide-y divide-[#eef2f8]">{forAction.map(row)}</ul>
        </section>
      )}

      {overseen.some((r) => !forAction.includes(r)) && !isAdmin && (
        <section className="gp-card overflow-hidden">
          <h2 className="px-5 pt-4 text-sm font-extrabold uppercase text-[#14305f]">Teachers on leave · for substitution</h2>
          <ul className="divide-y divide-[#eef2f8]">{overseen.filter((r) => !forAction.includes(r)).map(row)}</ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="gp-card h-fit p-3 sm:p-4">
          <div className="mb-2 flex items-stretch gap-1.5 font-display font-extrabold text-white">
            <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="flex items-center bg-[#08348c] px-2 sm:px-4"><ChevronLeft className="h-5 w-5" /></button>
            <div className="flex min-w-0 flex-1 items-center justify-center bg-[#d60000] py-1">
              <select aria-label="Month" value={month.getMonth()} onChange={(e) => setMonth(new Date(month.getFullYear(), Number(e.target.value), 1))}
                className="min-w-0 cursor-pointer appearance-none bg-transparent text-center text-xl uppercase tracking-wide text-white sm:text-2xl">
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i} className="text-base text-[#0f2748]">{new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'long' })}</option>)}
              </select>
            </div>
            <div className="flex items-center bg-[#08348c] px-2 text-lg sm:px-4 sm:text-2xl">{month.getFullYear()}</div>
            <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="flex items-center bg-[#08348c] px-2 sm:px-4"><ChevronRight className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 border-2 border-[#08348c] bg-[#08348c] p-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, n) => (
              <div key={d} className={`rounded-md bg-white py-1 text-xs font-black uppercase sm:text-base ${n === 0 ? 'text-[#d60000]' : 'text-[#08348c]'}`}>{d}</div>
            ))}
            {cells.map((day, i) => {
              if (!day) return <div key={`e${i}`} className="rounded-md bg-white" />;
              const out = onDay(day);
              const sunday = new Date(`${day}T12:00:00`).getDay() === 0;
              const holiday = holidayOn(day);
              const chosen = picked.includes(day);
              return (
                <button key={day} type="button" onClick={() => tapDay(day)} aria-pressed={chosen}
                  title={holiday?.name ?? out.map((r) => getTeacherName(r.teacherId)).join(', ')}
                  className={`flex aspect-square min-w-0 overflow-hidden sm:aspect-auto flex-col items-center justify-start rounded-md p-0.5 font-bold transition sm:h-[clamp(2.75rem,calc((100dvh-22rem)/6),5.5rem)] ${
                    chosen ? 'bg-[#1d4fc4] text-white'
                    : out.length ? 'bg-[#fdf3d3] hover:bg-[#fbeab0]'
                    : 'bg-white hover:bg-[#e8effb]'
                  } ${day === today ? 'ring-4 ring-inset ring-[#e8b93a]' : ''}`}>
                  <span className={`block text-lg font-black leading-tight sm:text-xl ${chosen ? 'text-white' : sunday || holiday ? 'text-[#d60000]' : 'text-[#08348c]'}`}>{Number(day.slice(8))}</span>
                  {holiday && <span className={`hidden sm:block w-full truncate text-[9px] leading-3 ${chosen ? 'text-white' : 'text-[#d60000]'}`}>{holiday.name}</span>}
                  {out.slice(0, 1).map((r) => (
                    <span key={r.id} className="mt-0.5 hidden sm:block w-full truncate rounded bg-[#e8b93a] px-0.5 text-[10px] font-bold leading-4 text-[#0f2748]">
                      {shortName(getTeacherName(r.teacherId))}
                    </span>
                  ))}
                  {out.length > 0 && <span className={`mt-auto rounded-full bg-[#e8b93a] px-1.5 text-[10px] font-bold leading-4 text-[#0f2748] sm:hidden`}>{out.length}</span>}
                  {out.length > 1 && <span className={`hidden sm:inline text-[10px] leading-4 ${chosen ? 'text-white' : 'text-[#0f2748]'}`}>+{out.length - 1} more</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-4 text-[11px] font-semibold text-[#5a6a86]">
            {CAL_KEY.map(([color, label]) => (
              <span key={label} className="inline-flex items-center gap-1.5"><i className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>
            ))}
          </div>
          {viewDay && (
            <div className="mt-3 rounded-2xl bg-[#f3f8ff] px-4 py-3 text-xs text-[#334b6b]">
              <strong className="text-[#0f2748]">{nice(viewDay)}</strong>
              {holidayOn(viewDay) && ` · ${holidayOn(viewDay)!.name}`}
              {onDay(viewDay).length === 0 ? ' · No one is on leave.' : (
                <ul className="mt-1 space-y-0.5">
                  {onDay(viewDay).map((r) => (
                    <li key={r.id}>• <strong>{getTeacherName(r.teacherId)}</strong> ({r.gradeLevel}) · {statusText(r)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-5">
        {!isAdmin && (
          <section className="gp-card h-fit space-y-3 p-5">
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">File a leave</h2>
            <label className="block text-xs font-bold text-[#334b6b]">Type of leave
              <select value={type} onChange={(e) => setType(e.target.value)} className={field}>
                {LEAVE_TYPES.map((t) => <option key={t[0]} value={t[0]}>{t[1]}</option>)}
              </select>
            </label>
            <button type="button" aria-pressed={type === 'wellness'} onClick={() => setType('wellness')}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-sm font-extrabold ${type === 'wellness' ? 'border-cyan-500 bg-cyan-50 text-[#0d2b5c]' : 'border-dashed border-[#9bbbe8] text-[#14308f]'}`}>
              {type === 'wellness' ? '✓ Wellness Leave added' : '+ Wellness Leave'}
            </button>
            {type === 'others' && <input value={otherType} maxLength={60} onChange={(e) => setOtherType(e.target.value)} placeholder="Kind of leave" className={field} />}
            {type === 'wellness' && (
              <div role="status" className={`rounded-xl px-3 py-2 text-xs font-bold ${used >= WELLNESS_MAX ? 'bg-rose-50 text-rose-700' : 'bg-[#f3f8ff] text-[#14305f]'}`}>
                Wellness Leave {shownYear}: {used} of {WELLNESS_MAX} days used{used >= WELLNESS_MAX ? ' · fully consumed' : ''}
              </div>
            )}
            <label className="block text-xs font-bold text-[#334b6b]">Grade level (who will note)
              <select value={gradeLevel} onChange={(e) => setLevel(e.target.value)} className={field}>
                {Array.from(new Set([...gradeLevels, gradeLevel])).map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            <div className="text-xs text-[#334b6b]">
              <strong>{picked.length} working day(s):</strong> {picked.map(nice).join(', ') || 'tap dates on the calendar'}
            </div>
            {clashes.length > 0 && (
              <div role="alert" className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <strong>⚠ Possible conflict</strong>
                {clashes.map((c) => <div key={c.d}>{nice(c.d)}: {c.names.join(', ')}</div>)}
              </div>
            )}
            <button type="button" onClick={file} className="gp-btn-navy flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold">
              <Send className="h-4 w-4" /> Schedule &amp; fill out form
            </button>
          </section>
        )}
      <section className="gp-card overflow-hidden">
        <h2 className="px-5 pt-4 text-sm font-extrabold uppercase text-[#14305f]">{isAdmin ? 'All Leave Status' : 'My Leave Status'}</h2>
        {mine.length ? <ul className="divide-y divide-[#eef2f8]">{mine.map(row)}</ul> : <p className="px-5 py-4 text-sm text-[#5a6a86]">Nothing here yet.</p>}
      </section>
        </div>
      </div>


      {/* Reserved wellness leave slots: grade leaders see their level, coordinator and admin see all */}
      {(isAdmin || teacher?.isShsCoordinator || teacher?.gradeLeaderLevel) && (() => {
        const seeAll = isAdmin || Boolean(teacher?.isShsCoordinator);
        const slots = all.filter((r) => r.type === 'wellness' && active(r) &&
          (seeAll || r.gradeLevel === teacher?.gradeLeaderLevel) && r.dates.some((d) => d.startsWith(shownYear)));
        const people = Array.from(new Set(slots.map((r) => r.teacherId)))
          .sort((a, b) => getTeacherName(a).localeCompare(getTeacherName(b)));
        return (
          <section className="gp-card overflow-hidden">
            <header className="border-b border-[#e5ecf5] px-5 py-4">
              <h2 className="text-base font-extrabold text-[#0f2748]">Reserved Wellness Leave Slots · {shownYear}</h2>
              <p className="text-xs text-[#5a6a86]">{seeAll ? 'All grade levels' : teacher?.gradeLeaderLevel} · {WELLNESS_MAX} days per teacher per year</p>
            </header>
            {!people.length && <p className="px-5 py-6 text-center text-sm text-[#5a6a86]">No wellness leave reserved for {shownYear}.</p>}
            <ul className="divide-y divide-[#eef2f8]">
              {people.map((id) => {
                const used = all.filter((r) => r.teacherId === id && r.type === 'wellness' && active(r))
                  .flatMap((r) => r.dates).filter((d) => d.startsWith(shownYear)).length;
                const left = Math.max(0, WELLNESS_MAX - used);
                return (
                  <li key={id} className="flex items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0f2748]">{getTeacherName(id)}</p>
                      {slots.filter((r) => r.teacherId === id).map((r) => (
                        <p key={r.id} className="mt-1 text-xs text-[#334b6b]">
                          {r.dates.filter((d) => d.startsWith(shownYear)).map(nice).join(' · ')}
                          <span className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS[r.status][1]}`}>{statusText(r)}</span>
                        </p>
                      ))}
                    </div>
                    <div className="shrink-0 rounded-xl border border-[#dde3ee] bg-[#f8fbff] px-3 py-2 text-center">
                      <p className="text-lg font-extrabold text-[#0f2748]">{left}</p>
                      <p className="text-[11px] font-semibold text-[#5a6a86]">of {WELLNESS_MAX} days left</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })()}

      {correcting && (
        <LeaveCorrectionModal key={correcting.id} request={correcting} check={(dates) => checkDates(correcting, dates)}
          onClose={() => setCorrecting(null)}
          onSend={(correction) => { saveLeaveRequest({ ...correcting, correction }); setCorrecting(null); notify('Correction request sent.'); }} />
      )}
      {printing && <LeaveFormModal key={printing.id} request={printing} onClose={() => setPrinting(null)} />}
    </div>
  );
};

// Salary and illness details are only used for printing; they are never saved.
const LeaveFormModal: React.FC<{ request: LeaveRequest; onClose: () => void }> = ({ request, onClose }) => {
  const { state, getTeacherName } = useSchool();
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.4);
  const fit = useCallback((el: HTMLDivElement | null) => {
    if (el) setScale(el.clientWidth / 794);
  }, []);
  const full = getTeacherName(request.teacherId);
  const [form, setForm] = useState(() => {
    let last = '', first = '', middle = '';
    if (full.includes(',')) {
      [last, first = ''] = full.split(',').map((s) => s.trim());
      const initial = first.match(/^(.*\S)\s+([A-ZÑ]\.)$/);
      if (initial) [, first, middle] = initial;
    } else {
      const parts = full.trim().split(/\s+/);
      last = parts.length > 1 ? parts.pop()! : parts.join('');
      if (parts.length > 1 && /^[A-Z]\.$/.test(parts[parts.length - 1])) middle = parts.pop()!;
      first = last === full.trim() ? '' : parts.join(' ');
    }
    return {
      last, first, middle, position: '', salary: '', detail: '', detailText: '', commutation: false,
      others: request.type === 'wellness' || request.type === 'others' ? leaveLabel(request.type, request.otherType) : '',
    };
  });

  const html = leaveFormHtml({
    ...form,
    filed: nice(iso(new Date(request.filedAt))),
    type: request.type,
    otherType: request.otherType ?? '',
    days: request.dates.length,
    dates: request.dates.map(nice).join('; '),
    logoUrl: `${window.location.origin}/assets/logos/division.png`,
    principal: principalName(state),
    ...leaveSigners(state),
  });

  const input = (key: 'last' | 'first' | 'middle' | 'position' | 'salary', label: string) => (
    <label className="block text-xs font-bold text-[#334b6b]">{label}
      <input value={form[key]} maxLength={60} onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-2 text-sm text-[#0f2748]" />
    </label>
  );

  return (
    <Modal open title="Fill out Form 6" subtitle="Check the details, then print. One A4 page." onClose={onClose} maxWidthClass="max-w-3xl">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {input('last', 'Last name')}{input('first', 'First name')}{input('middle', 'Middle')}
        {input('position', 'Position')}{input('salary', 'Salary')}
        <label className="block text-xs font-bold text-[#334b6b]">Commutation
          <select value={form.commutation ? '1' : ''} onChange={(e) => setForm({ ...form, commutation: e.target.value === '1' })} className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-2 text-sm">
            <option value="">Not requested</option><option value="1">Requested</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-[#334b6b]">Details of leave (6B)
          <select value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-2 text-sm">
            {DETAIL_CHOICES.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
          </select>
        </label>
        {['abroad', 'ph', 'hospital', 'outpatient', 'women'].includes(form.detail) && (
          <label className="col-span-2 block text-xs font-bold text-[#334b6b]">Specify (not saved)
            <input value={form.detailText} maxLength={45} onChange={(e) => setForm({ ...form, detailText: e.target.value })} className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-2 text-sm" />
          </label>
        )}
        <div className="col-span-2 sm:col-span-3">
          <label className="block text-xs font-bold text-[#334b6b]">Reason (printed beside “Others” on Form 6, not saved)
            <input value={form.others} maxLength={60} onChange={(e) => setForm({ ...form, others: e.target.value })} className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-2 text-sm" />
          </label>
          <button type="button" disabled={form.others.includes('Wellness Leave')}
            onClick={() => setForm({ ...form, others: ['Wellness Leave', form.others].filter(Boolean).join(' - ').slice(0, 60) })}
            className="mt-1.5 rounded-full border border-cyan-500 px-3 py-1.5 text-xs font-extrabold text-[#0d2b5c] disabled:opacity-40">
            + Wellness Leave
          </button>
        </div>
      </div>
      <button type="button" onClick={() => { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); }}
        className="gp-btn-navy my-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold">
        <Printer className="h-4 w-4" /> Print / Save as PDF
      </button>
      {/* A4 preview, scaled to fit the screen */}
      <div ref={fit} className="mx-auto w-full overflow-hidden border border-slate-300" style={{ maxWidth: 595, aspectRatio: '210 / 297' }}>
        <iframe ref={frame} title="Leave form preview" srcDoc={html} className="origin-top-left border-0"
          style={{ width: 794, height: 1123, transform: `scale(${scale})` }} />
      </div>
    </Modal>
  );
};
