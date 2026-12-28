import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import type { TrackConfig } from '../types/school';
import { tracksFor } from '../utils/tracks';

const input = 'min-w-0 flex-1 rounded-xl border border-[#cfdceb] bg-white px-3 py-1.5 text-xs text-[#0f2748]';
const addBtn = 'gp-btn-navy rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap';

const AddBox: React.FC<{ placeholder: string; label: string; onAdd: (v: string) => { ok: boolean; error?: string } }> = ({ placeholder, label, onAdd }) => {
  const { notify } = useSchool();
  const [value, setValue] = useState('');
  return (
    <form className="flex gap-2" onSubmit={(e) => {
      e.preventDefault();
      const res = onAdd(value);
      if (res.ok) setValue('');
      else notify(res.error ?? 'Could not add.', 'warning');
    }}>
      <input aria-label={placeholder} className={input} value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" className={addBtn}>{label}</button>
    </form>
  );
};

const TrackCard: React.FC<{ track: TrackConfig }> = ({ track }) => {
  const { addTrackSpecialization, removeTrackSpecialization, updateTrackName, removeTrack } = useSchool();
  return (
    <div className="space-y-3 rounded-2xl border border-[#d9e3f0] bg-[#fbfdff] p-4">
      <div className="flex items-center gap-2">
        {/* Saved on leaving the box, so typing is never cut off */}
        <input key={track.name} aria-label="Track name" defaultValue={track.name}
          onBlur={(e) => { const el = e.target; updateTrackName(track.id, el.value); el.value = el.value.trim() || track.name; }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="min-w-0 flex-1 rounded-xl border border-[#cfdceb] bg-white px-3 py-1.5 font-display text-sm font-extrabold text-[#0f2748]" />
        <button type="button" onClick={() => window.confirm(`Delete the ${track.gradeLevel} ${track.name} track?`) && removeTrack(track.id)}
          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50">Delete track</button>
      </div>
      <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-[#5a6a86]">Specializations ({track.specializations.length})</div>
      <div className="flex flex-wrap gap-1.5">
        {track.specializations.map((sp) => (
          <span key={sp} className="inline-flex items-center gap-1.5 rounded-full border border-[#cfdceb] bg-white px-3 py-1 text-xs font-bold text-[#0f2748]">
            {sp}
            <button type="button" aria-label={`Remove ${sp} from ${track.name}`} onClick={() => removeTrackSpecialization(track.id, sp)} className="text-slate-400 hover:text-rose-600">×</button>
          </span>
        ))}
      </div>
      <AddBox placeholder="Add specialization" label="Add" onAdd={(v) => addTrackSpecialization(track.id, v)} />
    </div>
  );
};

/** Tracks and specializations, kept separately for each grade level. */
export const TrackManager: React.FC = () => {
  const { state, addTrack } = useSchool();
  return (
    <section className="gp-card overflow-hidden">
      <div className="border-b border-[#e5ecf5] bg-[#f6f9fe] px-5 py-3">
        <div className="font-display text-sm font-extrabold text-[#0f2748]">Tracks &amp; Specializations Configuration</div>
        <p className="text-[11px] text-[#5a6a86]">Each grade level has its own list. It feeds Section creation and Monthly Enrollment reports.</p>
      </div>
      <div className="space-y-5 p-5">
        {['Grade 11', 'Grade 12'].map((grade) => (
          <div key={grade} className="space-y-3">
            <h3 className="rounded-lg bg-[#0f2748] px-3 py-2 text-sm font-extrabold uppercase text-white">{grade}</h3>
            <div className="grid items-start gap-4 md:grid-cols-2">
              {tracksFor(state.trackConfigs, grade).map((t) => <TrackCard key={t.id} track={t} />)}
            </div>
            <div className="max-w-md">
              <AddBox placeholder={`New track for ${grade}`} label="Add track" onAdd={(v) => addTrack(grade, v)} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
