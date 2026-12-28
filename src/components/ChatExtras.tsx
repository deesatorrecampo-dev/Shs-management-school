import React, { useSyncExternalStore } from 'react';
import { ImagePlus, X } from 'lucide-react';

// Last time this user opened a chat on this device; newer messages count as unread.
export const markSeen = (key: string) => {
  try { localStorage.setItem(`gp_seen_${key}`, new Date().toISOString()); } catch { return; }
  window.dispatchEvent(new Event('gp-seen'));
};
export const readSeen = (key: string) => {
  try { return localStorage.getItem(`gp_seen_${key}`) ?? ''; } catch { return ''; }
};
const listen = (cb: () => void) => {
  window.addEventListener('gp-seen', cb);
  return () => window.removeEventListener('gp-seen', cb);
};
export const useSeen = (key: string) =>
  useSyncExternalStore(listen, () => { try { return localStorage.getItem(`gp_seen_${key}`) ?? ''; } catch { return ''; } });

// Shrinks a photo so it stays small enough to sync.
const shrink = (file: File, done: (url: string) => void) => {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    let max = 800, out = '';
    do {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', 0.65);
      max *= 0.8;
    } while (out.length > 110_000);
    URL.revokeObjectURL(url);
    done(out);
  };
  img.src = url;
};

export const AttachPhoto: React.FC<{ image: string; onChange: (url: string) => void }> = ({ image, onChange }) =>
  image ? (
    <button type="button" onClick={() => onChange('')} aria-label="Remove photo" className="relative shrink-0">
      <img src={image} alt="Attached" className="h-10 w-10 rounded-lg object-cover" />
      <X className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-rose-600 text-white" />
    </button>
  ) : (
    <label className="shrink-0 cursor-pointer p-1 text-[#14308f]" aria-label="Attach photo">
      <ImagePlus className="h-5 w-5" />
      <input type="file" accept="image/*" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) shrink(f, onChange);
        e.target.value = '';
      }} />
    </label>
  );

export const MessageContent: React.FC<{ m: { text: string; image?: string; deleted?: boolean }; mine: boolean; onUnsend: () => void }> = ({ m, mine, onUnsend }) =>
  m.deleted ? (
    <em className="opacity-70">Message unsent</em>
  ) : (
    <div className="whitespace-pre-wrap break-words leading-relaxed">
      {m.image && <img src={m.image} alt="Sent attachment" className="mb-1 max-h-64 w-full rounded-lg object-contain" />}
      {m.text}
      {mine && <button type="button" onClick={onUnsend} className="mt-1 block text-[10px] font-bold underline opacity-70">Unsend</button>}
    </div>
  );
