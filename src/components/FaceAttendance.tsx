// Face registration and scanning (same engine as ASRS: face-api TinyFaceDetector)
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';

const BASE = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/';
let ready: Promise<any> | null = null;
export const loadFaceApi = () =>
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

export const FaceAttendance: React.FC<{ learners: L[]; present: Set<string>; date: string; onPresent: (id: string, status: 'P' | 'L', photo?: string) => void }> = ({ learners, present, date, onPresent }) => {
  const [mode, setMode] = useState<'' | 'register' | 'scan'>('');
  const [faces, setFaces] = useState<Record<string, number[][]>>({});
  const [pick, setPick] = useState('');
  const [markAs, setMarkAs] = useState<'P' | 'L'>('P');
  const [scanned, setScanned] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const [msg, setMsg] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const announced = useRef(new Set<string>());
  const audio = useRef<AudioContext | null>(null);
  const [flash, setFlash] = useState('');
  const announce = (who: string) => {
    setFlash(who);
    window.setTimeout(() => setFlash(''), 2500);
    const a = audio.current;
    if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.2;
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.18);
  };
  const snap = () => {
    const v = video.current;
    if (!v?.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = Math.round((240 * v.videoHeight) / v.videoWidth);
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.65);
  };
  const mark = useRef((id: string, photo?: string) => onPresent(id, markAs, photo));
  mark.current = (id: string, photo?: string) => onPresent(id, markAs, photo);
  const name = (l: L) => `${l.lastName}, ${l.firstName}`;
  const current = pick || learners.find((l) => !faces[l.id])?.id || '';

  const refresh = async () => {
    const { data, error } = await supabase!.from('learner_faces').select('learner_id, descriptors').in('learner_id', learners.map((l) => l.id));
    if (error) setMsg(error.message);
    else setFaces(Object.fromEntries(data.map((r) => [r.learner_id, r.descriptors])));
  };

  const read = async () => {
    const api = await loadFaceApi();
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
      await loadFaceApi();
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
              if (!announced.current.has(best.l.id)) { announced.current.add(best.l.id); announce(name(best.l)); mark.current(best.l.id, snap()); }
              setScanned((x) => (x.includes(best.l.id) ? x : [...x, best.l.id]));
              setMsg(`✓ ${name(best.l)} marked present`);
            }
            last = best.l.id;
          } else last = '';
        }
      } finally { busy = false; }
    }, 700);
    return () => clearInterval(timer);
  }, [mode, faces, learners]);

  const step = (d: number) => {
    const i = learners.findIndex((l) => l.id === current);
    setPick(learners[(i + d + learners.length) % learners.length]?.id ?? '');
  };

  const capture = async () => {
    if (!current) return;
    try {
      setMsg('Capturing…');
      const { found } = await read();
      if (found.length !== 1) return setMsg(found.length ? 'Only one face should be in view.' : 'No face detected. Add more light and face the camera.');
      const staff = (await supabase!.auth.getUser()).data.user;
      const { error } = await supabase!.from('learner_faces').upsert({
        learner_id: current, descriptors: [Array.from(found[0].descriptor)],
        consent_by: `Written consent on file (confirmed by ${staff?.email ?? 'staff'})`, consent_at: new Date().toISOString(),
      });
      if (error) return setMsg(error.message);
      setMsg('✓ Face registered. Next learner.');
      setPick(learners.find((l) => l.id !== current && !faces[l.id])?.id ?? '');
      await refresh();
    } catch {
      setMsg('Could not capture. Check the camera permission and internet, then try again.');
    }
  };

  // Space bar = capture & next
  const shoot = useRef(capture);
  shoot.current = capture;
  useEffect(() => {
    if (mode !== 'register') return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); void shoot.current(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [mode]);

  const remove = async () => {
    if (!window.confirm('Delete this learner’s face data?')) return;
    const { error } = await supabase!.from('learner_faces').delete().eq('learner_id', current);
    setMsg(error ? error.message : 'Face data deleted.');
    await refresh();
  };

  const count = learners.filter((l) => faces[l.id]).length;
  const btn = 'flex-1 rounded-xl bg-[#e8eef7] px-4 py-3 text-sm sm:flex-none sm:px-5 font-bold text-[#0f2748] disabled:opacity-40';
  const scan = mode === 'scan';
  const left = learners.filter((l) => (scan ? present.has(l.id) : !faces[l.id]));
  const right = learners.filter((l) => (scan ? !present.has(l.id) : faces[l.id]));
  const card = (n: React.ReactNode, label: string, tone: string) => (
    <div className={`rounded-2xl border p-2 text-center sm:p-3 ${tone}`}>
      <div className="text-2xl font-extrabold sm:text-3xl">{n}</div>
      <div className="text-xs font-extrabold uppercase">{label}</div>
    </div>
  );
  const green = 'border-emerald-200 bg-emerald-50 text-emerald-700';
  const red = 'border-rose-200 bg-rose-50 text-rose-700';
  const list = (title: string, rows: L[], tone: string) => (
    <div>
      <h3 className="mb-2 text-sm font-extrabold uppercase text-[#14305f]">{title} · {rows.length}</h3>
      <ul className="max-h-60 space-y-1.5 sm:max-h-96 overflow-auto text-sm font-bold">
        {rows.map((l) => (
          <li key={l.id} onClick={() => !scan && setPick(l.id)} className={`cursor-pointer rounded-lg border-l-4 px-3 py-2 ${tone} ${!scan && l.id === current ? 'ring-2 ring-amber-400' : ''}`}>
            {name(l)}{scan && !faces[l.id] && <span className="font-normal text-slate-500"> · no face registered</span>}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => { audio.current ??= new AudioContext(); announced.current.clear(); setMode('scan'); }} className="gp-btn-navy rounded-xl px-4 py-2 text-xs font-extrabold">Scan faces</button>
      <button type="button" onClick={() => setMode('register')} className="gp-btn-line rounded-xl px-4 py-2 text-xs font-bold">Register face</button>
      {mode && (
        <div ref={box} className="fixed inset-0 z-50 overflow-auto bg-white">
          {flash && (
            <div role="status" className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-6">
              <div className="gp-scan-pop w-full max-w-sm overflow-hidden rounded-[2rem] bg-white text-center shadow-2xl">
                <div className={`flex justify-center bg-gradient-to-br py-10 ${markAs === 'L' ? 'from-amber-400 to-orange-600' : 'from-emerald-400 to-emerald-700'}`}>
                  <div className="relative h-36 w-36">
                    <span className="gp-scan-ring absolute inset-0 rounded-full border-4 border-white" />
                    <svg viewBox="0 0 52 52" aria-hidden="true" className="relative h-36 w-36 rounded-full bg-white shadow-xl">
                      <path className="gp-scan-tick" d="M14 27l8 8 16-17" fill="none" stroke={markAs === 'L' ? '#d97706' : '#059669'} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>
                <div className="px-6 py-6">
                  <div className="text-2xl font-extrabold text-[#0f2748]">{flash}</div>
                  <div className={`mt-3 inline-block rounded-full px-5 py-1.5 text-lg font-extrabold ${markAs === 'L' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                    Marked {markAs === 'L' ? 'Late' : 'Present'}
                  </div>
                </div>
              </div>
            </div>
          )}
          <h2 className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-r from-[#0b2450] to-[#1f4da8] px-4 py-3 text-lg font-extrabold text-white sm:px-6 sm:py-5 sm:text-2xl">
            <span>{scan ? 'Face scan attendance' : 'Register face'}</span>
            <button type="button" onClick={() => setMode('')} className="rounded-full bg-white/20 px-4 py-2 text-sm">Close</button>
          </h2>
          <div className="p-3 sm:p-5">
            <p className="mb-3 text-sm text-[#5a6a86]">{scan ? `${date} · ` : ''}{count} of {learners.length} registered{scan ? '' : '. Written consent from learner and parent/guardian is required.'}</p>
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <div className="relative">
                  <video ref={video} autoPlay muted playsInline className="aspect-[3/4] max-h-[58vh] w-full rounded-2xl bg-black object-cover sm:aspect-video sm:max-h-none sm:object-contain" />
                  {['left-[32%] top-[12%] border-l-4 border-t-4', 'right-[32%] top-[12%] border-r-4 border-t-4', 'bottom-[12%] left-[32%] border-b-4 border-l-4', 'bottom-[12%] right-[32%] border-b-4 border-r-4'].map((c) => <span key={c} className={`pointer-events-none absolute h-10 w-10 ${flash ? 'border-emerald-400' : 'border-white'} ${c}`} />)}
                  
                </div>
                <p className="my-2 text-sm font-bold">{msg}</p>
                {!scan && (
                  <>
                    <button type="button" onClick={() => void capture()} className="mb-2 w-full rounded-xl bg-gradient-to-r from-[#1f4da8] to-[#2b66c9] px-4 py-4 text-sm font-extrabold text-white">Consent on file: capture &amp; next · Space bar</button>
                    <p className="mb-2 text-xs text-[#5a6a86]">Data privacy (RA 10173): a numeric face template is stored, plus a photo of each attendance scan. It is voluntary and can be deleted anytime.</p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  {!scan && <><button type="button" onClick={() => step(-1)} className={btn}>Back</button><button type="button" onClick={() => step(1)} className={btn}>Skip</button><button type="button" disabled={!faces[current]} onClick={() => void remove()} className={btn}>Delete face data</button></>}
                  <button type="button" onClick={() => void box.current?.requestFullscreen?.()} className={btn}>⛶ Full screen</button>
                                  </div>
              </div>
              <div className="space-y-3">
                <label className="block text-sm font-bold text-[#334b6b]">{scan ? 'Mark as' : 'Student'}
                  {scan ? (
                    <select value={markAs} onChange={(e) => setMarkAs(e.target.value as 'P' | 'L')} className="w-full rounded-xl border-2 border-[#9bbbe8] px-3 py-2"><option value="P">Present</option><option value="L">Late</option></select>
                  ) : (
                    <select value={current} onChange={(e) => setPick(e.target.value)} className="w-full rounded-xl border-2 border-[#9bbbe8] px-3 py-2">{learners.map((l) => <option key={l.id} value={l.id}>{name(l)}</option>)}</select>
                  )}
                </label>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {scan ? card(left.length, 'Present', green) : card(left.length, 'Not yet', red)}
                  {scan ? card(right.length, 'Absent', red) : card(right.length, 'Registered', green)}
                  {card(`${scan ? scanned.length : count}/${scan ? count : learners.length}`, scan ? 'Scanned' : 'Progress', 'border-blue-200 bg-blue-50 text-[#14305f]')}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {list(scan ? 'Present' : 'Not yet registered', left, scan ? 'border-emerald-600 bg-emerald-50' : 'border-rose-600 bg-rose-50')}
                  {list(scan ? 'Absent' : 'Registered', right, scan ? 'border-rose-600 bg-rose-50' : 'border-emerald-600 bg-emerald-50')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
