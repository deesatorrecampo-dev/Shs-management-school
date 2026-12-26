// Face registration and scanning (same engine as ASRS: face-api TinyFaceDetector)
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';

const BASE = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/';
let ready: Promise<any> | null = null;
const load = () =>
  (ready ??= new Promise<any>((ok, no) => {
    const s = document.createElement('script');
    s.src = BASE + 'dist/face-api.js';
    s.onload = () => {
      const api = (window as any).faceapi;
      Promise.all(['tinyFaceDetector', 'faceLandmark68TinyNet', 'faceRecognitionNet']
        .map((n) => api.nets[n].loadFromUri(BASE + 'model/'))).then(() => ok(api), no);
    };
    s.onerror = no;
    document.head.appendChild(s);
  }).catch((e) => { ready = null; throw e; }));

type L = { id: string; lastName: string; firstName: string };

export const FaceAttendance: React.FC<{ learners: L[]; present: Set<string>; onPresent: (id: string) => void }> = ({ learners, present, onPresent }) => {
  const [mode, setMode] = useState<'' | 'register' | 'scan'>('');
  const [faces, setFaces] = useState<Record<string, number[][]>>({});
  const [pick, setPick] = useState('');
  const [consent, setConsent] = useState(false);
  const [parent, setParent] = useState('');
  const [msg, setMsg] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const mark = useRef(onPresent);
  mark.current = onPresent;
  const name = (l: L) => `${l.lastName}, ${l.firstName}`;
  const current = pick || learners.find((l) => !faces[l.id])?.id || '';

  const refresh = async () => {
    const { data, error } = await supabase!.from('learner_faces').select('learner_id, descriptors').in('learner_id', learners.map((l) => l.id));
    if (error) setMsg(error.message);
    else setFaces(Object.fromEntries(data.map((r) => [r.learner_id, r.descriptors])));
  };

  const read = async () => {
    const api = await load();
    const v = video.current;
    if (!v?.videoWidth) return { api, found: [] as any[] };
    const found = await api.detectAllFaces(v, new api.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
      .withFaceLandmarks(true).withFaceDescriptors();
    return { api, found };
  };

  // Camera runs only while a panel is open
  useEffect(() => {
    if (!mode) return;
    let stream: MediaStream | null = null;
    let off = false;
    void refresh();
    setMsg('Loading camera…');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }).then(async (s) => {
      if (off) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      video.current!.srcObject = s;
      await load();
      setMsg('Look at the camera, one learner at a time.');
    }).catch(() => setMsg('Camera or face model could not load. Allow camera access and check the internet.'));
    return () => { off = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [mode]);

  // Auto scan: the same learner must match twice in a row before being marked
  useEffect(() => {
    if (mode !== 'scan') return;
    let last = '';
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const { api, found } = await read();
        if (found.length === 1) {
          const ranked = learners.filter((l) => faces[l.id])
            .map((l) => ({ l, d: Math.min(...faces[l.id].map((a) => api.euclideanDistance(a, found[0].descriptor))) }))
            .sort((a, b) => a.d - b.d);
          const [best, next] = ranked;
          if (best && best.d < 0.5 && (!next || next.d - best.d > 0.05)) {
            if (last === best.l.id) {
              mark.current(best.l.id);
              setMsg(`✓ ${name(best.l)} marked present`);
            }
            last = best.l.id;
          } else last = '';
        }
      } finally { busy = false; }
    }, 700);
    return () => clearInterval(timer);
  }, [mode, faces, learners]);

  const capture = async () => {
    const { found } = await read();
    if (found.length !== 1) return setMsg('Exactly one face must be inside the camera view.');
    const { error } = await supabase!.from('learner_faces').upsert({
      learner_id: current, descriptors: [Array.from(found[0].descriptor)], consent_by: parent.trim(), consent_at: new Date().toISOString(),
    });
    if (error) return setMsg(error.message);
    setMsg('Face registered.');
    setPick(''); setConsent(false); setParent('');
    await refresh();
  };

  const remove = async () => {
    if (!window.confirm('Delete this learner’s face data?')) return;
    const { error } = await supabase!.from('learner_faces').delete().eq('learner_id', current);
    setMsg(error ? error.message : 'Face data deleted.');
    await refresh();
  };

  const count = learners.filter((l) => faces[l.id]).length;
  const btn = 'gp-btn-line rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-40';

  return (
    <>
      <button type="button" onClick={() => setMode('scan')} className="gp-btn-navy rounded-xl px-4 py-2 text-xs font-extrabold">Scan faces</button>
      <button type="button" onClick={() => setMode('register')} className={btn}>Register face</button>
      {mode && (
        <div className="fixed inset-0 z-50 overflow-auto bg-white p-4">
          <h2 className="mb-2 text-lg font-extrabold text-[#0f2748]">{mode === 'scan' ? 'Face scan attendance' : 'Register face'}</h2>
          <p className="mb-2 text-xs text-[#5a6a86]">{count} of {learners.length} registered</p>
          <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
            <div>
              <video ref={video} autoPlay muted playsInline className="w-full rounded-2xl bg-black" />
              <p className="my-2 text-sm font-bold">{msg}</p>
              <button type="button" onClick={() => setMode('')} className={btn}>Close</button>
            </div>
            {mode === 'register' ? (
              <div className="space-y-3 text-sm">
                <select value={current} onChange={(e) => { setPick(e.target.value); setConsent(false); setParent(''); }} className="w-full rounded-xl border px-3 py-2">
                  {learners.map((l) => <option key={l.id} value={l.id}>{faces[l.id] ? '✓ ' : '○ '}{name(l)}</option>)}
                </select>
                <p className="rounded-xl bg-amber-50 p-3 text-xs">
                  <b>Data privacy notice (RA 10173):</b> A numeric face template, not a photo, is stored and used only for school attendance.
                  Participation is voluntary; manual attendance is always available. Consent may be withdrawn and the data deleted at any time.
                </p>
                <input value={parent} onChange={(e) => setParent(e.target.value)} placeholder="Parent/guardian who signed the consent" className="w-full rounded-xl border px-3 py-2" />
                <label className="flex gap-2 text-xs font-bold">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  Signed written consent of the parent/guardian and the learner is on file.
                </label>
                <button type="button" disabled={!consent || !parent.trim() || !current} onClick={() => void capture()} className="gp-btn-navy w-full rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-40">Capture face</button>
                <button type="button" disabled={!faces[current]} onClick={() => void remove()} className={btn}>Delete face data</button>
              </div>
            ) : (
              <ul className="space-y-1 text-sm">
                <li className="font-extrabold">Present: {learners.filter((l) => present.has(l.id)).length} of {learners.length}</li>
                {learners.map((l) => (
                  <li key={l.id} className={`rounded-lg px-3 py-1 ${present.has(l.id) ? 'bg-emerald-50' : 'bg-rose-50'}`}>{present.has(l.id) ? '✓' : '○'} {name(l)}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
};
