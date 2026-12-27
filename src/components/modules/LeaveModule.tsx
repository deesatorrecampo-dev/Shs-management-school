import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Bot, ChevronLeft, ChevronRight, Cpu, Printer, Send, X } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { LeaveRequest, LeaveStatus } from '../../types/school';
import { DETAIL_CHOICES, LEAVE_TYPES, leaveFormHtml, leaveLabel } from '../../utils/leaveForm';
import { Modal } from '../Modal';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = (s: string) =>
  new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const active = (r: LeaveRequest) => r.status !== 'cancelled' && r.status !== 'disapproved';

const STATUS: Record<LeaveStatus, [string, string]> = {
  pending: ['For Grade Leader noting', 'bg-amber-100 text-amber-800'],
  noted: ['Noted · for recommendation', 'bg-sky-100 text-sky-800'],
  recommended: ['Recommended · for approval', 'bg-indigo-100 text-indigo-800'],
  approved: ['Approved', 'bg-emerald-100 text-emerald-800'],
  disapproved: ['Disapproved', 'bg-rose-100 text-rose-800'],
  cancelled: ['Cancelled', 'bg-slate-100 text-slate-600'],
};

// Circuit-board pattern for the header
const CIRCUIT = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" fill="none" stroke="#38e1ff" stroke-opacity=".22" stroke-width="1.5"><path d="M0 30h30l15 15h35m10 0h30M60 0v20l20 20M20 120V90l20-20h30l15 15h35M100 0v15"/><g fill="#38e1ff" fill-opacity=".45" stroke="none"><circle cx="85" cy="45" r="3.5"/><circle cx="80" cy="40" r="3"/><circle cx="100" cy="17" r="3"/><circle cx="45" cy="45" r="2.5"/><circle cx="70" cy="70" r="3"/></g></svg>'
)}")`;

// What this person may do next on a request (teacherId null = Admin).
export function nextLeaveActions(
  r: LeaveRequest,
  me: { isAdmin: boolean; teacherId: string | null; gradeLeaderLevel?: string; isShsCoordinator?: boolean }
): { status: LeaveStatus; label: string }[] {
  const own = r.teacherId === me.teacherId;
  if (own && !me.isAdmin) return [];
  const head = me.isAdmin || me.isShsCoordinator;
  const no = { status: 'disapproved' as LeaveStatus, label: 'Disapprove' };
  if (r.status === 'pending' && (head || me.gradeLeaderLevel === r.gradeLevel))
    return [{ status: 'noted', label: 'Note' }, ...(head ? [no] : [])];
  if (r.status === 'noted' && head) return [{ status: 'recommended', label: 'Recommend approval' }, no];
  if (r.status === 'recommended' && head) return [{ status: 'approved', label: 'Approve' }, no];
  return [];
}

export const LeaveModule: React.FC<{ teacherId: string | null }> = ({ teacherId }) => {
  const { state, saveLeaveRequest, notify, getTeacherName } = useSchool();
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

  const tapDay = (day: string) => {
    setViewDay(day);
    if (isAdmin) return;
    if (picked.includes(day)) return setPicked(picked.filter((d) => d !== day));
    const weekday = new Date(`${day}T12:00:00`).getDay();
    if (weekday === 0 || weekday === 6 || holidayOn(day)) return;
    if (all.some((r) => r.teacherId === teacherId && active(r) && r.dates.includes(day)))
      return notify('You already filed a leave on that date.', 'warning');
    setPicked([...picked, day].sort());
  };

  const file = () => {
    if (!teacherId || !picked.length) return notify('Tap the dates on the calendar first.', 'warning');
    if (type === 'others' && !otherType.trim()) return notify('Type the kind of leave.', 'warning');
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

  const forAction = all.filter((r) => nextLeaveActions(r, me).length).sort((a, b) => a.dates[0].localeCompare(b.dates[0]));
  const mine = all
    .filter((r) => (isAdmin ? !forAction.includes(r) : r.teacherId === teacherId))
    .sort((a, b) => b.filedAt.localeCompare(a.filedAt));

  const head = state.teachers.find((t) => t.isShsCoordinator)?.name ?? 'Ma’am Knoll';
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
      </ol>
    );
  };

  const row = (r: LeaveRequest) => (
    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0">
        <div className="text-sm font-extrabold text-[#0f2748]">
          {getTeacherName(r.teacherId)} <span className="font-semibold text-[#5a6a86]">· {r.gradeLevel}</span>
        </div>
        <div className="text-xs text-[#334b6b]">{leaveLabel(r.type, r.otherType)} · {r.dates.map(nice).join(', ')}</div>
        <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
      </div>
      <div className="order-last w-full">{tracker(r)}</div>
      <div className="flex flex-wrap gap-2">
        {nextLeaveActions(r, me).map((a) => (
          <button key={a.status} type="button" onClick={() => act(r, a.status)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold ${a.status === 'disapproved' ? 'border border-rose-300 text-rose-700' : 'gp-btn-navy'}`}>
            {a.label}
          </button>
        ))}
        {(r.teacherId === teacherId || isAdmin) && active(r) && (
          <button type="button" onClick={() => setPrinting(r)} className="gp-btn-line inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold">
            <Printer className="h-3.5 w-3.5" /> Form
          </button>
        )}
        {r.teacherId === teacherId && active(r) && r.status !== 'approved' && (
          <button type="button" onClick={() => window.confirm('Cancel this leave?') && saveLeaveRequest({ ...r, status: 'cancelled' })}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-rose-700">
            <X className="h-3.5 w-3.5" /> Cancel
          </button>
        )}
      </div>
    </li>
  );

  const field = 'w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2.5 text-sm font-semibold text-[#0f2748]';

  return (
    <div className="space-y-5">
      <header className="overflow-hidden rounded-3xl p-5 text-white shadow-xl sm:p-7"
        style={{ backgroundImage: `${CIRCUIT}, linear-gradient(120deg,#061228,#0d2b5c 55%,#10508a)` }}>
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/50 bg-cyan-400/10 text-cyan-200">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">
              <Cpu className="h-3.5 w-3.5" /> Smart Scheduler
            </div>
            <h1 className="font-display text-xl font-extrabold sm:text-2xl">Leave Scheduler</h1>
          </div>
        </div>
        <p className="mt-3 text-sm text-blue-100">Pick dates, see who is already out, file, then print Form 6.</p>
      </header>

      {forAction.length > 0 && (
        <section className="gp-card overflow-hidden border-l-4 border-l-cyan-500">
          <h2 className="px-5 pt-4 text-sm font-extrabold uppercase text-[#14305f]">Needs your action · {forAction.length}</h2>
          <ul className="divide-y divide-[#eef2f8]">{forAction.map(row)}</ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <section className="gp-card p-3 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="gp-btn-line rounded-full p-2.5"><ChevronLeft className="h-4 w-4" /></button>
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
            <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="gp-btn-line rounded-full p-2.5"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1 text-[11px] font-extrabold uppercase text-[#5a6a86]">{d}</div>
            ))}
            {cells.map((day, i) => {
              if (!day) return <div key={`e${i}`} />;
              const out = onDay(day);
              const weekend = [0, 6].includes(new Date(`${day}T12:00:00`).getDay());
              const holiday = holidayOn(day);
              const chosen = picked.includes(day);
              return (
                <button key={day} type="button" onClick={() => tapDay(day)} aria-pressed={chosen}
                  title={holiday?.name ?? out.map((r) => getTeacherName(r.teacherId)).join(', ')}
                  className={`min-h-14 rounded-xl border p-1 text-sm font-extrabold ${
                    chosen ? 'border-cyan-500 bg-[#0d2b5c] text-white ring-2 ring-cyan-300'
                    : holiday ? 'border-rose-200 bg-rose-50 text-rose-500'
                    : weekend ? 'border-transparent bg-slate-50 text-slate-400'
                    : out.length ? 'border-amber-300 bg-amber-50 text-[#0f2748]'
                    : 'border-[#dce6f5] bg-white text-[#0f2748] hover:bg-cyan-50'
                  } ${day === today ? 'underline underline-offset-4' : ''}`}>
                  <span className="block">{Number(day.slice(8))}</span>
                  {out.length > 0 && <span className="mx-auto mt-0.5 block w-fit rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{out.length} out</span>}
                </button>
              );
            })}
          </div>
          {viewDay && (
            <div className="mt-3 rounded-2xl bg-[#f3f8ff] px-4 py-3 text-xs text-[#334b6b]">
              <strong className="text-[#0f2748]">{nice(viewDay)}</strong>
              {holidayOn(viewDay) && ` · ${holidayOn(viewDay)!.name}`}
              {onDay(viewDay).length === 0 ? ' · No one is on leave.' : (
                <ul className="mt-1 space-y-0.5">
                  {onDay(viewDay).map((r) => (
                    <li key={r.id}>• <strong>{getTeacherName(r.teacherId)}</strong> ({r.gradeLevel}) · {STATUS[r.status][0]}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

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
      </div>

      <section className="gp-card overflow-hidden">
        <h2 className="px-5 pt-4 text-sm font-extrabold uppercase text-[#14305f]">{isAdmin ? 'Other requests' : 'My leave requests'}</h2>
        {mine.length ? <ul className="divide-y divide-[#eef2f8]">{mine.map(row)}</ul> : <p className="px-5 py-4 text-sm text-[#5a6a86]">Nothing here yet.</p>}
      </section>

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
