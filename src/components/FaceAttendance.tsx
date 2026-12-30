// Face registration and scanning (same engine as ASRS: face-api TinyFaceDetector)
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { femaleVoice } from './FinalGrades';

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
  // Full screen camera. The CSS layer also covers browsers without the Fullscreen API (e.g. iPhone).
  const [full, setFull] = useState(false);
  const openFull = () => {
    setFull(true);
    box.current?.requestFullscreen?.().catch(() => {});
  };
  const closeFull = () => {
    setFull(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  useEffect(() => {
    const change = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const video = useRef<HTMLVideoElement>(null);
  const announced = useRef(new Set<string>());
  const markRef = useRef<'P' | 'L'>('P');
  const audio = useRef<AudioContext | null>(null);
  const [flash, setFlash] = useState('');
  const [saved, setSaved] = useState('');
  const [warn, setWarn] = useState('');
  const overlay = useRef<HTMLCanvasElement>(null);
  const [mirror, setMirror] = useState(() => {
    try { return localStorage.getItem('gp_camera_mirror') !== 'off'; } catch { return true; }
  });
  const flipped = useRef(mirror);
  flipped.current = mirror;
  const toggleMirror = () => {
    setMirror(!mirror);
    try { localStorage.setItem('gp_camera_mirror', mirror ? 'off' : 'on'); } catch { /* not saved */ }
  };

  // Load the face models early so the scanner opens without waiting.
  useEffect(() => { void loadFaceApi().catch(() => {}); }, []);

  // Corner brackets and a remark around each face.
  const draw = (boxes: { x: number; y: number; width: number; height: number }[], label = '', color = '#ffffff') => {
    const c = overlay.current;
    const v = video.current;
    if (!c || !v?.videoWidth) return;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const g = c.getContext('2d')!;
    for (const b of boxes) {
      const x = flipped.current ? c.width - b.x - b.width : b.x;
      const len = b.width / 4;
      g.strokeStyle = color;
      g.lineWidth = Math.max(4, c.width / 130);
      g.lineCap = 'round';
      for (const [px, py, dx, dy] of [[x, b.y, 1, 1], [x + b.width, b.y, -1, 1], [x, b.y + b.height, 1, -1], [x + b.width, b.y + b.height, -1, -1]]) {
        g.beginPath();
        g.moveTo(px + dx * len, py);
        g.lineTo(px, py);
        g.lineTo(px, py + dy * len);
        g.stroke();
      }
      if (!label) continue;
      const size = Math.max(18, c.width / 30);
      g.font = `800 ${size}px sans-serif`;
      const w = Math.min(c.width, g.measureText(label).width + size);
      const lx = Math.max(0, Math.min(c.width - w, x + b.width / 2 - w / 2));
      const ly = Math.max(0, b.y - size * 2);
      g.fillStyle = color;
      g.fillRect(lx, ly, w, size * 1.6);
      g.fillStyle = color === '#facc15' ? '#1f2937' : '#ffffff';
      g.textBaseline = 'middle';
      g.fillText(label, lx + size / 2, ly + size * 0.8, w - size);
    }
  };
  // Voices load late on some browsers, so ask for them before the first scan.
  useEffect(() => { window.speechSynthesis?.getVoices(); }, []);
  // Spoken greeting after a successful scan, in the same voice and speed as Final Grades.
  const greet = (text = 'Have a nice day!') => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    const chosen = femaleVoice(synth.getVoices().filter((v) => /^en/i.test(v.lang)));
    if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
    u.rate = 0.8;
    // Some phones drop speech if cancel() runs while idle, or stay paused after an app switch.
    if (synth.speaking || synth.pending) synth.cancel();
    synth.resume();
    synth.speak(u);
  };
  const announce = (who: string) => {
    // who is "Lastname, Firstname". Capitals are softened so the voice does not spell them out.
    const last = who.split(',')[0].toLowerCase().replace(/(^|[\s-])(\S)/g, (_, a, b) => a + b.toUpperCase());
    greet(`Have a nice day, ${last}!`);
    setFlash(who);
    window.setTimeout(() => setFlash(''), 1100);
    const a = audio.current;
    if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.2;
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.18);
  };
  const buzz = () => {
    const a = audio.current;
    if (a) {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'square';
      o.frequency.value = 220;
      g.gain.value = 0.2;
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(a.currentTime + 0.45);
    }
    navigator.vibrate?.([200, 100, 200]);
  };
  const snap = () => {
    const v = video.current;
    if (!v?.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = Math.round((240 * v.videoHeight) / v.videoWidth);
    const g = c.getContext('2d');
    if (!g) return undefined;
    g.save();
    if (flipped.current) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0, c.width, c.height);
    g.restore();
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, c.height - 16, c.width, 16);
    g.fillStyle = '#fff';
    g.font = '10px sans-serif';
    g.fillText(new Date().toLocaleString('en-PH'), 4, c.height - 5);
    return c.toDataURL('image/jpeg', 0.65);
  };
  markRef.current = markAs;
  const mark = useRef((id: string, photo?: string) => onPresent(id, markAs, photo));
  mark.current = (id: string, photo?: string) => onPresent(id, markAs, photo);
  const name = (l: L) => `${l.lastName}, ${l.firstName}`;
  const current = pick || learners.find((l) => !faces[l.id])?.id || '';

  const refresh = async () => {
    const { data, error } = await supabase!.from('learner_faces').select('learner_id, descriptors').in('learner_id', learners.map((l) => l.id));
    if (error) setMsg(error.message);
    else setFaces(Object.fromEntries(data.map((r) => [r.learner_id, r.descriptors])));
  };

  const read = async (size = 416) => {
    const api = await loadFaceApi();
    const v = video.current;
    if (!v?.videoWidth) return { api, found: [] as any[] };
    const found = await api.detectAllFaces(v, new api.TinyFaceDetectorOptions({ inputSize: size, scoreThreshold: 0.3 }))
      .withFaceLandmarks(true).withFaceDescriptors();
    return { api, found };
  };

  // Bumping this number restarts the camera (phones can stop it after a call, lock screen or app switch).
  const [cam, setCam] = useState(0);
  useEffect(() => {
    if (!mode) return;
    const back = () => { if (document.visibilityState === 'visible') setCam((n) => n + 1); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [mode]);

  // Camera runs only while a panel is open
  useEffect(() => {
    if (!mode) return;
    let stream: MediaStream | null = null;
    let off = false;
    void refresh();
    setMsg('Loading camera…');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }).then(async (s) => {
      if (off) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      s.getVideoTracks()[0]?.addEventListener('ended', () => { if (!off) setCam((n) => n + 1); });
      video.current!.srcObject = s;
      await video.current!.play().catch(() => {});
      const api = await loadFaceApi();
      // Warm up the three models now, so the first real scan is not the slow one.
      setMsg('Preparing scanner…');
      const blank = document.createElement('canvas');
      blank.width = blank.height = 150;
      await api.detectAllFaces(blank, new api.TinyFaceDetectorOptions({ inputSize: 320 }));
      await api.nets.faceLandmark68TinyNet.detectLandmarks(blank);
      await api.nets.faceRecognitionNet.computeFaceDescriptor(blank);
      setMsg('Look at the camera, one learner at a time.');
    }).catch(() => setMsg('Camera or face model could not load. Allow camera access and check the internet.'));
    return () => { off = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [mode, cam]);

  // Auto scan: runs back to back. A close match is marked at once; a weaker one must match twice.
  useEffect(() => {
    if (mode !== 'scan') return;
    let last = '';
    let stopped = false;
    let timer = 0;
    let crowd = 0; // frames in a row with 2+ faces
    let alone = 0; // frames in a row without a second face
    let unknown = 0;
    let warned = '';
    let fails = 0;
    let empty = 0; // frames in a row with no face
    const alarm = (text: string) => {
      if (warned !== text) { warned = text; setWarn(text); buzz(); }
    };
    const calm = () => { warned = ''; setWarn(''); };
    setWarn('');
    const tick = async () => {
      try {
        if (video.current?.paused) await video.current.play().catch(() => {});
        // After a few empty frames, every other one is checked at a bigger size to catch small or dim faces.
        const { api, found } = await read(empty >= 3 && empty % 2 ? 416 : 320);
        if (stopped) return;
        fails = 0;
        empty = found.length ? 0 : empty + 1;
        if (empty === 40) setMsg('No face seen. Move closer, face the light, or tap Restart camera.');
        if (empty === 0) setMsg((m) => (m.startsWith('No face seen') ? 'Look at the camera, one learner at a time.' : m));
        const boxes = found.map((f: any) => f.detection.box);
        if (found.length > 1) {
          last = '';
          alone = 0;
          unknown = 0;
          if (++crowd >= 2) alarm(`${found.length} people detected. Only one person at a time.`);
          draw(boxes, 'Another person detected', '#dc2626');
        } else if (++alone < 3 && crowd > 0) {
          // Wait until the second person has really left before marking anyone.
          last = '';
          draw(boxes, 'Checking…', '#facc15');
        } else if (!found.length) {
          crowd = 0;
          unknown = 0;
          last = '';
          calm();
          draw(boxes);
        } else {
          crowd = 0;
          const ranked = learners.filter((l) => faces[l.id])
            .map((l) => ({ l, d: Math.min(...faces[l.id].map((a) => api.euclideanDistance(a, found[0].descriptor))) }))
            .sort((a, b) => a.d - b.d);
          const [best, next] = ranked;
          if (best && best.d < 0.5 && (!next || next.d - best.d > 0.05)) {
            unknown = 0;
            calm();
            const done = announced.current.has(best.l.id);
            if (done || best.d < 0.4 || last === best.l.id) {
              if (!done) {
                announced.current.add(best.l.id);
                announce(name(best.l));
                mark.current(best.l.id, snap());
                setScanned((x) => (x.includes(best.l.id) ? x : [...x, best.l.id]));
                setMsg(`✓ ${name(best.l)} marked ${markRef.current === 'L' ? 'late' : 'present'}`);
              }
              draw(boxes, `✓ ${name(best.l)}${done ? ' (already scanned)' : ''}`, '#16a34a');
            } else draw(boxes, 'Checking…', '#facc15');
            last = best.l.id;
          } else {
            last = '';
            if (++unknown >= 5) alarm('Person not recognized. Register the face or mark manually.');
            draw(boxes, 'Not recognized', '#dc2626');
          }
        }
      } catch (e) {
        // Camera or model not ready yet; after many failures, show why.
        if (++fails === 30 && !stopped) setMsg(`Face detector error: ${e instanceof Error ? e.message : String(e)}`);
      }
      if (!stopped) timer = window.setTimeout(tick, 60);
    };
    void tick();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [mode, faces, learners.map((l) => l.id).join()]);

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
      const who = learners.find((l) => l.id === current);
      setSaved(who ? name(who) : '');
      window.setTimeout(() => setSaved(''), 1600);
      greet('Face registered');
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
            {!scan && faces[l.id] && <span className="text-emerald-700">✅ </span>}{name(l)}{scan && !faces[l.id] && <span className="font-normal text-slate-500"> · no face registered</span>}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => { audio.current ??= new AudioContext(); window.speechSynthesis?.speak(new SpeechSynthesisUtterance(' ')); announced.current.clear(); setMode('scan'); }} className="gp-btn-navy rounded-xl px-4 py-2 text-xs font-extrabold">Scan faces</button>
      <button type="button" onClick={() => { window.speechSynthesis?.speak(new SpeechSynthesisUtterance(' ')); setSaved(''); setMode('register'); }} className="gp-btn-line rounded-xl px-4 py-2 text-xs font-bold">Register face</button>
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
          {saved && (
            <div role="status" className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-6">
              <div className="gp-scan-pop w-full max-w-sm rounded-[2rem] bg-white p-8 text-center shadow-2xl">
                <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-emerald-600 text-6xl font-extrabold text-white">✓</div>
                <div className="mt-4 text-2xl font-extrabold text-[#0f2748]">{saved}</div>
                <div className="mt-2 text-lg font-extrabold text-emerald-700">Face registered</div>
              </div>
            </div>
          )}
          <h2 className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-r from-[#0b2450] to-[#1f4da8] px-4 py-3 text-lg font-extrabold text-white sm:px-6 sm:py-5 sm:text-2xl">
            <span>{scan ? 'Face scan attendance' : 'Register face'}</span>
            <button type="button" onClick={() => { closeFull(); setMode(''); }} className="rounded-full bg-white/20 px-4 py-2 text-sm">Close</button>
          </h2>
          <div className="p-3 sm:p-5">
            <p className="mb-3 text-sm text-[#5a6a86]">{scan ? `${date} · ` : ''}{count} of {learners.length} registered{scan ? '' : '. Written consent from learner and parent/guardian is required.'}</p>
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <div className={full ? 'fixed inset-0 z-[55] h-[100dvh] w-screen bg-black' : 'relative'}>
                  <video ref={video} autoPlay muted playsInline className={`bg-black ${full ? 'h-full w-full object-cover' : 'w-full rounded-2xl object-cover portrait:aspect-[3/4] portrait:max-h-[65dvh] landscape:aspect-video landscape:max-h-[75dvh]'} ${mirror ? '-scale-x-100' : ''}`} />
                  <canvas ref={overlay} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${full ? '' : 'rounded-2xl'}`} />
                  {full && (
                    <>
                      <button type="button" onClick={closeFull} className="absolute right-3 top-[calc(env(safe-area-inset-top,0px)+12px)] rounded-full bg-black/60 px-4 py-2 text-sm font-bold text-white">Exit full screen</button>
                      <div className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] space-y-2 text-center">
                        {(warn && scan) || msg ? <p className={`rounded-xl px-4 py-3 text-sm font-bold text-white ${warn && scan ? 'bg-rose-700' : 'bg-black/60'}`}>{scan && warn ? warn : msg}</p> : null}
                        {!scan && <button type="button" onClick={() => void capture()} className="w-full rounded-xl bg-[#1f4da8] px-4 py-4 text-sm font-extrabold text-white">Consent on file: capture &amp; next</button>}
                      </div>
                    </>
                  )}
                </div>
                {scan && warn && (
                  <div role="alert" className="mt-2 rounded-xl border-2 border-rose-600 bg-rose-50 px-4 py-3 text-base font-extrabold text-rose-700">
                    ⚠ {warn}
                  </div>
                )}
                <p className="my-2 text-sm font-bold">{msg}</p>
                {!scan && (
                  <>
                    <button type="button" onClick={() => void capture()} className="mb-2 w-full rounded-xl bg-gradient-to-r from-[#1f4da8] to-[#2b66c9] px-4 py-4 text-sm font-extrabold text-white">Consent on file: capture &amp; next · Space bar</button>
                    <p className="mb-2 text-xs text-[#5a6a86]">Data privacy (RA 10173): a numeric face template is stored, plus a photo of each attendance scan. It is voluntary and can be deleted anytime.</p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  {!scan && <><button type="button" onClick={() => step(-1)} className={btn}>Back</button><button type="button" onClick={() => step(1)} className={btn}>Skip</button><button type="button" disabled={!faces[current]} onClick={() => void remove()} className={btn}>Delete face data</button></>}
                  <button type="button" onClick={toggleMirror} className={btn}>Flip view</button>
                  <button type="button" onClick={() => setCam((n) => n + 1)} className={btn}>Restart camera</button>
                  <button type="button" onClick={openFull} className={btn}>⛶ Full screen</button>
                                  </div>
              </div>
              <div className="space-y-3">
                <label className="block text-sm font-bold text-[#334b6b]">{scan ? 'Mark as' : 'Student'}
                  {scan ? (
                    <select value={markAs} onChange={(e) => setMarkAs(e.target.value as 'P' | 'L')} className="w-full rounded-xl border-2 border-[#9bbbe8] px-3 py-2"><option value="P">Present</option><option value="L">Late</option></select>
                  ) : (
                    <select value={current} onChange={(e) => setPick(e.target.value)} className="w-full rounded-xl border-2 border-[#9bbbe8] px-3 py-2">{learners.map((l) => <option key={l.id} value={l.id}>{faces[l.id] ? '✅ ' : ''}{name(l)}</option>)}</select>
                  )}
                </label>
                {!scan && faces[current] && <p className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-700">✅ Face already registered</p>}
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
