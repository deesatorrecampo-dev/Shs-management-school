import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { FaceScanLog } from '../types/school';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const ScanPhotos: React.FC<{ scans: FaceScanLog[]; initialDate: string }> = ({ scans, initialDate }) => {
  const { deleteFaceScans } = useSchool();
  const [date, setDate] = useState(initialDate);
  const rows = scans.filter((s) => s.date === date);
  const btn = 'rounded-xl bg-[#e8eef7] px-4 py-2 text-xs font-bold text-[#0f2748] disabled:opacity-40';

  const download = () => {
    const cards = rows
      .map((s) => `<figure>${s.photoDataUrl ? `<img src="${esc(s.photoDataUrl)}">` : ''}<figcaption><b>${esc(s.learnerName)}</b><br>${esc(s.sectionName)}<br>${esc(s.time)}</figcaption></figure>`)
      .join('');
    const html = `<!doctype html><meta charset="utf-8"><title>Attendance photos ${date}</title><style>body{font-family:Arial}figure{display:inline-block;width:240px;vertical-align:top}img{width:100%}</style><h1>Attendance photos: ${date}</h1>${cards}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = `attendance-photos-${date}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-bold text-[#0f2748]" />
        <button type="button" disabled={!rows.length} onClick={download} className="gp-btn-navy rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-40">Download report</button>
        <button
          type="button"
          disabled={!rows.length}
          onClick={() => window.confirm(`Delete all ${rows.length} photo(s) for ${date}? Attendance marks stay.`) && deleteFaceScans(rows.map((r) => r.id))}
          className={btn}
        >
          Delete this day
        </button>
      </div>
      <p className="text-sm font-extrabold text-[#0f2748]">{rows.length} photo(s)</p>
      <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto">
        {rows.map((s) => (
          <div key={s.id} className="rounded-xl border border-[#d5deee] bg-white p-2">
            {s.photoDataUrl && <img src={s.photoDataUrl} alt={s.learnerName} className="w-full rounded-lg" />}
            <div className="mt-1 text-sm font-extrabold text-[#0f2748]">{s.learnerName}</div>
            <div className="text-xs text-[#5a6a86]">{s.sectionName}</div>
            <div className="text-xs text-[#5a6a86]">{s.time}</div>
            <button
              type="button"
              onClick={() => window.confirm(`Delete this photo of ${s.learnerName}? The attendance mark stays.`) && deleteFaceScans([s.id])}
              className="mt-2 w-full rounded-lg border border-rose-200 py-1.5 text-xs font-extrabold text-rose-700 hover:bg-rose-50"
            >
              Delete photo
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
