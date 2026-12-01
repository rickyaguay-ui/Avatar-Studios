import { useEffect, useState } from 'react';

// Live-only app intro: "The Deadline" storyboard, shown full screen the first time someone opens the site.
export const INTRO_SLIDES = Array.from({ length: 9 }, (_, i) => `/intro/slide-${i + 1}.jpg`);
export const INTRO_SEEN_KEY = 'avatar-studios-intro-seen';
export const INTRO_REPLAY_EVENT = 'avatar-studios-intro-replay';
const SLIDE_MS = 3500;

export const introSeen = (): boolean => { try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* private mode: it just shows again next visit */ } };

export function LiveIntro({ onDone }: { onDone: () => void }) {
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
    <div role="dialog" aria-modal="true" aria-label="Avatar Studios intro" data-testid="live-intro"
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
