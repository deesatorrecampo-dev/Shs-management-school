import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSchool } from '../context/SchoolContext';
import { loadFaceApi } from './FaceAttendance';
import { Modal } from './Modal';

interface Props { termId: string; guardianName: string; getLogin: () => { username: string; pin: string } | null; onDone: (name: string) => void }

export const ParentConfirm: React.FC<Props> = ({ termId, guardianName, getLogin, onDone }) => {
  const [open, setOpen] = useState(false);
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState(guardianName);
  const [relation, setRelation] = useState('');
  const [photo, setPhoto] = useState('');
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => {
    if (!open || !agree || photo) return;
    let stream: MediaStream | null = null;
    let off = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }).then((s) => {
      if (off) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      if (video.current) video.current.srcObject = s;
    }).catch(() => setMsg('Allow camera access to continue.'));
    return () => { off = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [open, agree, photo]);

  const take = async () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    setMsg('Checking the photo…');
    try {
      const api = await loadFaceApi();
      const found = await api.detectAllFaces(v, new api.TinyFaceDetectorOptions());
      if (found.length !== 1) return setMsg('Show one face only, inside the brackets.');
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = Math.round((320 * v.videoHeight) / v.videoWidth);
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      setPhoto(c.toDataURL('image/jpeg', 0.7));
      setMsg('Photo captured.');
    } catch {
      setMsg('Face check could not load. Check the internet and try again.');
    }
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const c = e.currentTarget, r = c.getBoundingClientRect(), x = c.getContext('2d')!;
    x.lineWidth = 2.5;
    x.lineCap = 'round';
    x.lineTo(((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height);
    x.stroke();
    setSigned(true);
  };

  const submit = async () => {
    const login = getLogin();
    if (!login || !supabase) return setMsg('Please sign in again, then retry.');
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('learner-portal', {
      body: { ...login, confirm: { termId, guardianName: name.trim(), relation: relation.trim(), photo, signature: pad.current!.toDataURL('image/png'), consent: true } },
    });
    setBusy(false);
    if (error || !data?.saved) return setMsg(data?.error ?? 'Not saved. Please tell your class adviser.');
    onDone(name.trim());
    setOpen(false);
  };

  const field = 'w-full rounded-lg border border-[#cfdceb] px-3 py-2 text-sm';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">Parent / guardian confirmation</button>
      <Modal open={open} title="Parent / guardian confirmation" subtitle={`${termId} grades`} onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <label className="flex gap-2 rounded-lg bg-[#f4f7fc] p-3 text-xs text-[#334b6b]">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>Data Privacy Act of 2012 (RA 10173): I agree that the school collects my name, face photo and signature only to verify that I acknowledged these grades. Only authorized school staff may view them. I may ask to see, correct or delete them through the school’s Data Protection Officer. Mouyon ko niini.</span>
          </label>
          {agree && (
            <>
              <div className="relative">
                {photo ? <img src={photo} alt="Captured parent" className="w-full rounded-lg" /> : <video ref={video} autoPlay muted playsInline className="w-full rounded-lg bg-black" />}
                {!photo && ['left-1/4 top-4 border-l-4 border-t-4', 'right-1/4 top-4 border-r-4 border-t-4', 'bottom-4 left-1/4 border-b-4 border-l-4', 'bottom-4 right-1/4 border-b-4 border-r-4'].map((c) => <span key={c} className={`absolute h-8 w-8 border-[#f6dc82] ${c}`} />)}
              </div>
              <button type="button" onClick={() => (photo ? setPhoto('') : void take())} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">{photo ? 'Retake' : 'Take photo'}</button>
              <input aria-label="Parent or guardian name" placeholder="Full name of parent / guardian" value={name} onChange={(e) => setName(e.target.value)} className={field} />
              <input aria-label="Relationship" placeholder="Relationship (e.g. Mother)" value={relation} onChange={(e) => setRelation(e.target.value)} className={field} />
              <p className="text-xs text-[#506581]">Sign inside the box:</p>
              <canvas ref={pad} width={500} height={180} className="w-full touch-none rounded-lg border-2 border-dashed border-[#a9b8cf]"
                onPointerDown={(e) => { drawing.current = true; const c = e.currentTarget, r = c.getBoundingClientRect(), x = c.getContext('2d')!; x.beginPath(); x.moveTo(((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height); }}
                onPointerMove={draw} onPointerUp={() => (drawing.current = false)} onPointerLeave={() => (drawing.current = false)} />
              <button type="button" onClick={() => { pad.current!.getContext('2d')!.clearRect(0, 0, 500, 180); setSigned(false); }} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Clear signature</button>
            </>
          )}
          {msg && <p role="status" className="text-sm font-bold text-[#0f2748]">{msg}</p>}
          <button type="button" disabled={busy || !agree || !photo || !signed || !name.trim() || !relation.trim()} onClick={() => void submit()} className="gp-btn-navy w-full rounded-full py-2.5 text-sm font-bold disabled:opacity-40">{busy ? 'Saving…' : 'Submit confirmation'}</button>
        </div>
      </Modal>
    </>
  );
};

export const ParentProofs: React.FC<{ sectionId?: string }> = ({ sectionId }) => {
  const { state } = useSchool();
  const learnerName = (id: string) => {
    const l = state.learners.find((x) => x.id === id);
    return l ? `${l.lastName}, ${l.firstName}` : id;
  };
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState('Loading…');
  const [zoom, setZoom] = useState('');
  useEffect(() => {
    let q = supabase?.from('parent_confirmations').select('*');
    if (sectionId) q = q?.in('learner_id', state.learners.filter((l) => l.sectionId === sectionId).map((l) => l.id));
    void q?.order('confirmed_at', { ascending: false }).limit(100)
      .then(({ data, error }) => { setRows(data ?? []); setMsg(error ? 'Could not load the confirmations.' : data?.length ? '' : 'No confirmations yet.'); });
  }, [sectionId]);
  return (
    <section className="gp-card p-5">
      <h2 className="text-lg font-extrabold text-[#0f2748]">Parent Confirmations</h2>
      {msg && <p className="text-sm text-[#506581]">{msg}</p>}
      {rows.map((r) => (
        <div key={`${r.learner_id}-${r.term_id}`} className="flex flex-wrap items-center gap-3 border-t border-[#eef2f8] py-3 text-sm">
          <button type="button" onClick={() => setZoom(r.photo)}><img src={r.photo} alt="Parent (tap to enlarge)" className="h-20 rounded-lg" /></button>
          <button type="button" onClick={() => setZoom(r.signature)}><img src={r.signature} alt="Signature (tap to enlarge)" className="h-16 rounded-lg border border-[#e5ecf5]" /></button>
          <div><strong>{learnerName(r.learner_id)}</strong>, {r.term_id}<br />{r.guardian_name} ({r.relation})<br />{new Date(r.confirmed_at).toLocaleString('en-PH')}</div>
        </div>
      ))}
      {zoom && (
        <button type="button" onClick={() => setZoom('')} aria-label="Close picture" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4">
          <img src={zoom} alt="Enlarged" className="max-h-full w-full max-w-lg rounded-xl bg-white object-contain" />
        </button>
      )}
    </section>
  );
};
