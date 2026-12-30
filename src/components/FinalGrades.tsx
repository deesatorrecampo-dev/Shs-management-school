import { groupLearners } from '../utils/tracks';
import React, { useEffect, useRef, useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { addPlusPoints, calculateLearnerGrade, formatLearnerFullName, getGradeDescriptor } from '../utils/grading';
import { officialSubject } from '../utils/ecrWeights';
import type { Learner, TermId } from '../types/school';

const TERMS: TermId[] = ['T1', 'T2', 'T3'];
const LABELS = ['First Term', 'Second Term', 'Third Term', 'Final Grade'];
// Browsers do not report a voice's gender, so female voices are matched by name (listed best first)
const FEMALE_VOICES = [/blessica/i, /rosa/i, /aria|jenny|michelle/i, /samantha/i, /zira/i, /google us english/i, /\bfemale\b/i, /ava|allison|susan|karen|moira|tessa|victoria|libby|sonia|hazel/i];
export const femaleVoice = (list: SpeechSynthesisVoice[]) => {
  for (const name of FEMALE_VOICES) {
    const found = list.find((v) => name.test(v.name));
    if (found) return found;
  }
  return undefined;
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const FinalGrades: React.FC<{ assignmentId: string; learners: Learner[]; bar: React.ReactNode }> = ({ assignmentId, learners, bar }) => {
  const { state, getSubjectById, getSectionName } = useSchool();
  const assignment = state.assignments.find((a) => a.id === assignmentId)!;
  const subject = getSubjectById(assignment.subjectId)?.title ?? 'Subject';
  const termCount = officialSubject(subject)?.terms || 3;

  const groups = groupLearners(learners, state.sections);
  const groupOf = new Map(groups.flatMap((g) => g.learners.map((l) => [l.id, g.label] as const)));
  const rows = groups.flatMap((g) => g.learners)
    .map((l) => {
      const own: number[] = []; // term grades before plus points
      let hasPlus = false;
      const grades: (number | null)[] = TERMS.map((t) => {
        const items = state.assessments.filter((a) => a.assignmentId === assignmentId && a.termId === t);
        const g = calculateLearnerGrade(l.id, items, state.scores, assignment.weights, state.gradingMode).finalGrade;
        const plus = state.plusPoints?.[`${assignmentId}::${t}::${l.id}`] ?? 0;
        if (g === null) return null;
        own.push(g);
        if (plus > 0) hasPlus = true;
        return addPlusPoints(g, plus);
      });
      const done = grades.filter((g): g is number => g !== null);
      let final = done.length === termCount ? Math.round(done.reduce((s, g) => s + g, 0) / termCount) : null;
      if (final !== null && hasPlus && own.reduce((s, g) => s + g, 0) / own.length < 100) final = Math.min(99, final);
      return { l, grades: [...grades, final], final };
    });

  // Read aloud
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [lang, setLang] = useState('en');
  const [voice, setVoice] = useState('');
  const [rate, setRate] = useState(0.8);
  const [now, setNow] = useState<{ row: number; col: number; total: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const run = useRef(0);
  useEffect(() => {
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener('voiceschanged', load);
    return () => { run.current++; synth.removeEventListener('voiceschanged', load); synth.cancel(); };
  }, [synth]);

  const langVoices = voices.filter((v) => (lang === 'fil' ? /^(fil|tl)/i : /^en/i).test(v.lang));
  const autoVoice = femaleVoice(langVoices);

  const stop = () => { run.current++; synth?.cancel(); setNow(null); setPaused(false); };
  // Reads column `col` from learner `start` downward
  const read = (start: number, col: number) => {
    if (!synth) return;
    stop();
    const id = run.current;
    const next = (i: number) => {
      if (id !== run.current) return;
      if (i >= rows.length) return setNow(null);
      const { l, grades } = rows[i];
      setNow({ row: i, col, total: rows.length });
      document.getElementById(`fg-${i}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const u = new SpeechSynthesisUtterance(`${l.lastName}. ${grades[col] ?? (lang === 'fil' ? 'walang grado' : 'no grade')}`);
      u.lang = lang === 'fil' ? 'fil-PH' : 'en-US';
      const chosen = voices.find((v) => v.name === voice) ?? autoVoice;
      if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
      u.rate = rate;
      u.onend = () => window.setTimeout(() => next(i + 1), 600);
      synth.speak(u);
    };
    next(start);
  };

  const slip = (r: (typeof rows)[number]) => {
    const w = window.open('', '_blank', 'width=520,height=600');
    if (!w) return;
    w.document.write(`<title>Grade Slip</title><body style="font-family:sans-serif;padding:24px"><h3>${esc(state.meta.name)}</h3><p><b>${esc(formatLearnerFullName(r.l))}</b><br>${esc(subject)} · ${esc(getSectionName(assignment.sectionId))} · SY ${esc(state.meta.schoolYear)}</p><table border="1" cellpadding="8" style="border-collapse:collapse;width:100%">${LABELS.map((n, i) => `<tr><td>${n}</td><td>${r.grades[i] ?? ''}</td></tr>`).join('')}</table><p>${r.final === null ? '' : getGradeDescriptor(r.final)}</p></body>`);
    w.document.close();
    w.print();
  };

  const btn = 'rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-40';
  const sel = 'rounded-lg border border-[#cfdceb] bg-white px-2 py-1 text-sm';
  const cell = 'border border-[#9aa8c0] px-3 py-2 text-center';
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white text-[#0f2748]">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <button type="button" disabled={!now} className={`${btn} bg-[#2457b8]`} onClick={() => { if (paused) synth?.resume(); else synth?.pause(); setPaused(!paused); }}>
          {paused ? '▶ Resume' : '⏸ Pause'}
        </button>
        <button type="button" className={`${btn} bg-[#b91c1c]`} onClick={stop}>■ Stop</button>
        <div className="min-w-[220px] flex-1 text-center">
          {now ? (
            <>
              <div className="text-xs font-bold uppercase tracking-widest text-[#5a6a86]">Now reading · {LABELS[now.col]} · {now.row + 1} / {now.total}</div>
              <div className="font-serif text-4xl font-bold uppercase sm:text-6xl">
                {rows[now.row]?.l.lastName} <span className="rounded-xl bg-[#ffe08a] px-4">{rows[now.row]?.grades[now.col] ?? '—'}</span>
              </div>
            </>
          ) : <div className="font-bold text-[#5a6a86]">{synth ? 'Read aloud: tap a grade or a column heading to start' : 'Read aloud is not supported in this browser'}</div>}
        </div>
        <select aria-label="Language" className={sel} value={lang} onChange={(e) => { setLang(e.target.value); setVoice(''); }}>
          <option value="en">English (clear)</option><option value="fil">Filipino</option>
        </select>
        <select aria-label="Voice" className={sel} value={voice} onChange={(e) => setVoice(e.target.value)}>
          <option value="">{autoVoice ? 'Female voice (auto)' : 'Default voice'}</option>
          {langVoices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
        </select>
        <select aria-label="Speed" className={sel} value={rate} onChange={(e) => setRate(Number(e.target.value))}>
          <option value={0.8}>Slow</option><option value={1}>Normal</option><option value={1.25}>Fast</option>
        </select>
      </div>
      {bar}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 bg-[#d9d9d9] text-xs font-bold uppercase">
            <tr>
              <th className={cell}>#</th><th className={cell}>Learners’ Names</th>
              {LABELS.map((n, i) => <th key={n} className={cell}><button type="button" className="font-bold uppercase underline decoration-dotted" onClick={() => read(0, i)}>{n}</button></th>)}
              <th className={cell}>Descriptor</th><th className={cell}>Remark</th><th className={cell} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <React.Fragment key={r.l.id}>
                {groupOf.get(r.l.id) !== groupOf.get(rows[i - 1]?.l.id) && <tr><td colSpan={9} className="bg-[#dbe8ff] px-3 py-1 font-bold uppercase">{groupOf.get(r.l.id)}</td></tr>}
                <tr id={`fg-${i}`}>
                  <td className={cell}>{i + 1}</td>
                  <td className="border border-[#9aa8c0] px-3 py-2 font-semibold">{formatLearnerFullName(r.l)}</td>
                  {r.grades.map((g, c) => (
                    <td key={c} className={`${cell} ${now?.row === i && now.col === c ? 'bg-[#ffe08a]' : c === 3 ? 'bg-[#c9f0d9]' : ''}`}>
                      <button type="button" className="h-full w-full py-1 font-bold" onClick={() => read(i, c)}>{g ?? '—'}</button>
                    </td>
                  ))}
                  <td className={cell}>{r.final === null ? '' : getGradeDescriptor(r.final)}</td>
                  <td className={cell}>{r.final === null ? '' : r.final >= 75 ? 'PASSED' : 'FAILED'}</td>
                  <td className={cell}><button type="button" className="rounded-lg bg-[#e8eef8] px-3 py-1 font-bold" onClick={() => slip(r)}>Slip</button></td>
                </tr>
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
