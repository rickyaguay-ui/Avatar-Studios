import { useEffect, useRef, useState } from 'react';
import { INTRO_SEQUENCE } from './introSequence';

// Live-only app intro, shown full screen the first time someone opens the site and from the Intro button:
// the five welcome clips, then The Deadline video (introSequence.ts).
export const INTRO_SLIDES = Array.from({ length: 9 }, (_, i) => `/intro/slide-${i + 1}.jpg`);
export const INTRO_SEEN_KEY = 'avatar-studios-intro-seen';
export const INTRO_REPLAY_EVENT = 'avatar-studios-intro-replay';
export const STORYBOARD_OPEN_EVENT = 'avatar-studios-storyboard-open';
const SLIDE_MS = 3500;

export const introSeen = (): boolean => { try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* private mode: it just shows again next visit */ } };

/** The old 9-slide "Deadline" storyboard. No longer the intro (the Deadline video replaces it); kept for reuse. */
export function StoryboardIntro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const last = INTRO_SLIDES.length - 1;
  const done = () => { markSeen(); onDone(); };

  useEffect(() => {
    if (i >= last) return;
    const t = setTimeout(() => setI((n) => n + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, last]);

  useEffect(() => { INTRO_SLIDES.forEach((src) => { const im = new Image(); im.src = src; }); }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Avatar Studios storyboard" data-testid="storyboard-intro"
      className="fixed inset-0 z-[60] bg-black flex flex-col items-center justify-center p-3">
      <img key={i} src={INTRO_SLIDES[i]} alt={`Intro scene ${i + 1} of ${INTRO_SLIDES.length}`}
        className="max-w-full max-h-[80vh] rounded-lg object-contain animate-[fadein_.6s_ease]" />
      <div className="flex items-center gap-2 mt-4" aria-hidden>
        {INTRO_SLIDES.map((_, n) => <span key={n} className={`h-1.5 w-6 rounded-full ${n <= i ? 'bg-gold-400' : 'bg-ink-700'}`} />)}
      </div>
      <div className="flex gap-2 mt-4">
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} className="px-4 py-2 rounded-md text-sm bg-ink-800 text-ink-50 disabled:opacity-40">Back</button>
        {i < last
          ? <button onClick={() => setI(i + 1)} className="px-4 py-2 rounded-md text-sm bg-ink-800 text-ink-50">Next</button>
          : <button onClick={done} className="px-4 py-2 rounded-md text-sm font-semibold bg-gold-400 text-ink-950">Enter the studio</button>}
        {i < last && <button onClick={done} className="px-4 py-2 rounded-md text-sm text-ink-400 hover:text-ink-50 underline">Skip</button>}
      </div>
      <style>{'@keyframes fadein{from{opacity:0}to{opacity:1}}'}</style>
    </div>
  );
}

/** The Live intro: the five welcome clips, then The Deadline, back to back. It stops on the last frame. */
export function LiveIntro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [blocked, setBlocked] = useState(false);   // browser refused autoplay with sound: show a Play button
  const [ended, setEnded] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const clip = INTRO_SEQUENCE[i];
  const last = INTRO_SEQUENCE.length - 1;
  const done = () => { markSeen(); onDone(); };

  const play = () => { const el = ref.current; if (!el) return; el.play().then(() => setBlocked(false)).catch(() => setBlocked(true)); };
  useEffect(() => { setEnded(false); play(); }, [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') done(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Warm the next clip so the cut is gapless.
  useEffect(() => { const nx = INTRO_SEQUENCE[i + 1]; if (!nx) return; const v = document.createElement('video'); v.preload = 'auto'; v.src = nx.src; }, [i]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Avatar Studios intro" data-testid="live-intro"
      className="fixed inset-0 z-[60] bg-black flex flex-col items-center justify-center p-3">
      <div className="relative w-full max-w-6xl">
        <video ref={ref} key={clip.id} src={clip.src} poster={clip.poster} playsInline preload="auto" data-testid="intro-video"
          className="w-full max-h-[78vh] rounded-lg bg-black object-contain"
          onEnded={() => (i < last ? setI(i + 1) : setEnded(true))} />
        {blocked && (
          <button onClick={play} data-testid="intro-play" className="absolute inset-0 m-auto h-16 w-56 rounded-full bg-gold-400 text-ink-950 font-semibold text-lg shadow-lg">
            Play intro
          </button>
        )}
        <div className="absolute left-3 top-3 text-xs uppercase tracking-widest text-gold-300/90 bg-black/50 rounded px-2 py-1">
          {String(i + 1).padStart(2, '0')} // {clip.title}
        </div>
      </div>
      {clip.caption && <p className="w-full max-w-6xl text-center text-ink-50 text-base mt-3 leading-snug">{clip.caption}</p>}
      <div className="flex items-center gap-2 mt-3" aria-hidden>
        {INTRO_SEQUENCE.map((c, n) => <span key={c.id} className={`h-1.5 w-6 rounded-full ${n <= i ? 'bg-gold-400' : 'bg-ink-700'}`} />)}
      </div>
      <div className="flex gap-2 mt-3">
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} className="px-4 py-2 rounded-md text-sm bg-ink-800 text-ink-50 disabled:opacity-40">Back</button>
        {i < last && <button onClick={() => setI(i + 1)} className="px-4 py-2 rounded-md text-sm bg-ink-800 text-ink-50">Next</button>}
        <button onClick={done} className={i === last || ended ? 'px-4 py-2 rounded-md text-sm font-semibold bg-gold-400 text-ink-950' : 'px-4 py-2 rounded-md text-sm text-ink-400 hover:text-ink-50 underline'}>
          {i === last || ended ? 'Enter the studio' : 'Skip'}
        </button>
      </div>
    </div>
  );
}

/** Mounts the intro on first visit and again when "Replay intro" is pressed. */
export function IntroGate() {
  const [open, setOpen] = useState(() => !introSeen());
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(INTRO_REPLAY_EVENT, on);
    return () => window.removeEventListener(INTRO_REPLAY_EVENT, on);
  }, []);
  return open ? <LiveIntro onDone={() => setOpen(false)} /> : null;
}

/** Opens the old 9-slide Deadline storyboard from the Preloaded menu. */
export function StoryboardGate() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(STORYBOARD_OPEN_EVENT, on);
    return () => window.removeEventListener(STORYBOARD_OPEN_EVENT, on);
  }, []);
  return open ? <StoryboardIntro onDone={() => setOpen(false)} /> : null;
}
