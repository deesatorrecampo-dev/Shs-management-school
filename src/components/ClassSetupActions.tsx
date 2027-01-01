import { SpecPicker } from './SpecControls';
import { sectionSpecs, specFields, trackOf, tracksFor } from '../utils/tracks';
import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import type { Section, Subject } from '../types/school';

const field = 'mt-1 w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]';
const editBtn = 'inline-flex items-center gap-1 rounded-full border border-[#cfdceb] bg-white px-3 py-1.5 text-xs font-bold text-[#14308f] hover:bg-[#eef4ff]';
const delBtn = 'inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50';

const Buttons: React.FC<{ name: string; onEdit: () => void; onDelete: () => void }> = ({ name, onEdit, onDelete }) => (
  <div className="inline-flex gap-2">
    <button type="button" className={editBtn} onClick={onEdit} aria-label={`Edit ${name}`}><Pencil className="h-3.5 w-3.5" /> Edit</button>
    <button type="button" className={delBtn} onClick={onDelete} aria-label={`Delete ${name}`}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
  </div>
);

const Modal: React.FC<{ title: string; onSave: () => void; onClose: () => void; children: React.ReactNode }> = ({ title, onSave, onClose, children }) => (
  <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4 text-left">
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }} className="max-h-[90vh] w-full max-w-md space-y-3 overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
      <h3 className="font-display text-lg font-extrabold text-[#0f2748]">{title}</h3>
      {children}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Cancel</button>
        <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">Save changes</button>
      </div>
    </form>
  </div>
);

const Label: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => (
  <label className="block text-xs font-bold text-[#334b6b]">{text}{children}</label>
);

export const SubjectActions: React.FC<{ subject: Subject }> = ({ subject }) => {
  const { updateSubject, deleteSubject } = useSchool();
  const [draft, setDraft] = useState<Subject | null>(null);
  return (
    <>
      <Buttons name={subject.code} onEdit={() => setDraft(subject)}
        onDelete={() => window.confirm(`Delete subject ${subject.code}?`) && deleteSubject(subject.id)} />
      {draft && (
        <Modal title="Edit subject" onClose={() => setDraft(null)} onSave={() => updateSubject(draft) && setDraft(null)}>
          <Label text="Code"><input className={field} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} /></Label>
          <Label text="Subject title"><input className={field} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Label>
          <Label text="Category">
            <select className={field} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as Subject['category'] })}>
              <option>Core</option><option>Applied</option><option>Specialized</option>
            </select>
          </Label>
          <Label text="Grade level">
            <select className={field} value={draft.gradeLevel ?? ''} onChange={(e) => setDraft({ ...draft, gradeLevel: (e.target.value || undefined) as Subject['gradeLevel'] })}>
              <option value="">Grade 11 and 12</option><option>Grade 11</option><option>Grade 12</option>
            </select>
          </Label>
          <Label text="Units"><input className={field} value={draft.units ?? ''} onChange={(e) => setDraft({ ...draft, units: e.target.value })} /></Label>
          <div className="grid grid-cols-3 gap-2">
            {(['WW', 'PT', 'QA'] as const).map((k) => (
              <Label key={k} text={`${k} %`}>
                <input type="number" min={0} max={100} className={field} value={draft.defaultWeights[k]}
                  onChange={(e) => setDraft({ ...draft, defaultWeights: { ...draft.defaultWeights, [k]: Number(e.target.value) } })} />
              </Label>
            ))}
          </div>
          <p className="text-[11px] text-[#5a6a86]">New weights apply to future taggings only.</p>
        </Modal>
      )}
    </>
  );
};

export const SectionActions: React.FC<{ section: Section }> = ({ section }) => {
  const { state, updateSection, deleteSection } = useSchool();
  const [draft, setDraft] = useState<Section | null>(null);
  const track = trackOf(state.trackConfigs, draft ?? undefined);
  return (
    <>
      <Buttons name={section.name} onEdit={() => setDraft(section)}
        onDelete={() => window.confirm(`Delete section ${section.name}?`) && deleteSection(section.id)} />
      {draft && (
        <Modal title="Edit section" onClose={() => setDraft(null)} onSave={() => updateSection(draft) && setDraft(null)}>
          <Label text="Section name"><input className={field} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Label>
          <Label text="Grade level">
            <select className={field} value={draft.gradeLevel} onChange={(e) => {
              const options = tracksFor(state.trackConfigs, e.target.value).map((t) => t.name);
              const track = options.includes(draft.track) ? draft.track : options[0] ?? '';
              setDraft({ ...draft, gradeLevel: e.target.value, track, ...specFields([]) });
            }}>
              {Array.from(new Set(['Grade 11', 'Grade 12', draft.gradeLevel])).map((g) => <option key={g}>{g}</option>)}
            </select>
          </Label>
          <Label text="Track">
            <select className={field} value={draft.track} onChange={(e) => setDraft({ ...draft, track: e.target.value, ...specFields([]) })}>
              {Array.from(new Set([...tracksFor(state.trackConfigs, draft.gradeLevel).map((t) => t.name), draft.track])).map((t) => <option key={t}>{t}</option>)}
            </select>
          </Label>
          <SpecPicker options={track?.specializations ?? []} value={sectionSpecs(draft)} onChange={(v) => setDraft({ ...draft, ...specFields(v) })} />
          <Label text="Room"><input className={field} value={draft.room} onChange={(e) => setDraft({ ...draft, room: e.target.value })} /></Label>
        </Modal>
      )}
    </>
  );
};
