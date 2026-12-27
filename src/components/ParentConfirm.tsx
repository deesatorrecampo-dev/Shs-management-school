import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSchool } from '../context/SchoolContext';
import { loadFaceApi } from './FaceAttendance';
import { Modal } from './Modal';

interface Props { learnerName: string; grades: { title: string; grade: number | null }[]; termId: string; guardianName: string; getLogin: () => { username: string; pin: string } | null; onDone: (name: string) => void }

export const ParentConfirm: React.FC<Props> = ({ termId, guardianName, learnerName, grades, getLogin, onDone }) => {
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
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
    setThanks(true);
  };

  const closeThanks = () => {
    setThanks(false);
    setOpen(false);
    onDone(name.trim());
  };

  const field = 'w-full rounded-lg border border-[#cfdceb] px-3 py-2 text-sm';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">Parent / guardian confirmation</button>
      <Modal open={open} title="Grade report confirmation" subtitle={`${learnerName} · ${termId}`} onClose={() => (thanks ? closeThanks() : setOpen(false))}>
        {thanks ? (
          <div role="status" className="space-y-3 py-4 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-600 text-4xl text-white">✓</div>
            <h3 className="text-xl font-extrabold text-[#0f2748]">Thank you!</h3>
            <p className="text-sm text-[#42526b]">Thank you for verifying your child’s grades. Your informed decisions are very much appreciated and mean a lot to your learner.</p>
            <button type="button" onClick={closeThanks} className="gp-btn-navy rounded-full px-8 py-2.5 text-sm font-bold">Done</button>
          </div>
        ) : (
        <div className="space-y-3">
          <h3 className="font-extrabold text-[#0f2748]">1. Grade report</h3>
          <table className="w-full text-sm">
            <tbody>
              {grades.map((g) => <tr key={g.title} className="border-b border-[#eef2f8]"><td className="py-2">{g.title}</td><td className="py-2 text-right font-bold">{g.grade ?? 'No grade yet'}</td></tr>)}
            </tbody>
          </table>
          <h3 className="font-extrabold text-[#0f2748]">2. Data Privacy Notice</h3>
          <p className="rounded-xl bg-[#f4f6fc] p-3 text-sm text-[#334b6b]">The school collects your name, relationship to the learner, face photo and electronic signature only to record that you reviewed this grade report. Only authorized school staff may view them. Under the Data Privacy Act of 2012 (RA 10173), you may ask to see, correct or delete them through the school’s Data Protection Officer.</p>
          <label className="flex gap-3 text-sm text-[#0f2748]">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I have read the notice and I consent. I am the parent / guardian of {learnerName} and I have seen this grade report.</span>
          </label>
          {agree && (
            <>
              <h3 className="font-extrabold text-[#0f2748]">3. Face photo</h3>
              <div className="relative">
                {photo ? <img src={photo} alt="Captured parent" className="w-full rounded-lg" /> : <video ref={video} autoPlay muted playsInline className="w-full rounded-lg bg-black" />}
                {!photo && ['left-1/4 top-4 border-l-4 border-t-4', 'right-1/4 top-4 border-r-4 border-t-4', 'bottom-4 left-1/4 border-b-4 border-l-4', 'bottom-4 right-1/4 border-b-4 border-r-4'].map((c) => <span key={c} className={`absolute h-8 w-8 border-[#f6dc82] ${c}`} />)}
              </div>
              <button type="button" onClick={() => (photo ? setPhoto('') : void take())} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">{photo ? 'Retake' : 'Take photo'}</button>
              <h3 className="font-extrabold text-[#0f2748]">4. Parent / guardian</h3>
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
        )}
      </Modal>
    </>
  );
};
