import { useEffect, useRef, useState } from 'react';

// Live-only "Showcase" player: the four finals showcase videos, each with its own button.
// The files live in src/live/showcase-videos/ and are copied to /showcase/ by the Live build only
// (see liveShowcaseVideos in vite.config.ts), so the Demo build never gets them.
// startMuted: only The Deadline (and the intro clips) narrate by default; the other three keep their narration
// but open muted, so they can run quietly behind the talk, with a "Sound on" button to hear them.
export interface ShowcaseVideo { id: string; title: string; blurb: string; file: string; startMuted: boolean }

export const SHOWCASE_VIDEOS: ShowcaseVideo[] = [
  { id: 'deadline', title: 'The Deadline', blurb: 'AI/ML 1003, Room 211: the anchor photo to stained glass to cyborg, then the 9-scene story.', file: '01_The_Deadline_AI_ML_1003_Room_211', startMuted: false },
  { id: 'professor', title: 'AI Professor Showcase', blurb: 'The real professor photo, side by side with nine avatar styles.', file: '02_AI_Professor_Avatar_Showcase', startMuted: true },
  { id: 'campus', title: 'Rose State Campus', blurb: 'Two real anchors and Rose State College campus scenes.', file: '03_Rose_State_Campus_Showcase', startMuted: true },
  { id: 'how-it-works', title: 'How It Works', blurb: 'The architecture comic and a walk through the live app.', file: '04_Avatar_Studios_How_It_Works_Reel', startMuted: true },
];

export const videoSrc = (v: ShowcaseVideo) => `/showcase/${v.file}.mp4`;
export const posterSrc = (v: ShowcaseVideo) => `/showcase/${v.file}.jpg`;
export const SHOWCASE_OPEN_EVENT = 'avatar-studios-showcase-open';

/** Full-screen showcase: a button per video; the picked one plays large with controls. */
export function ShowcasePlayer({ onClose, start = 0 }: { onClose: () => void; start?: number }) {
  const [i, setI] = useState(start);
  const v = SHOWCASE_VIDEOS[i];
  const ref = useRef<HTMLVideoElement>(null);
  const [soundOn, setSoundOn] = useState(!v.startMuted);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = !SHOWCASE_VIDEOS[i].startMuted;
    setSoundOn(on);
    el.muted = !on;
    el.load();
    el.play().catch(() => { /* autoplay blocked: the controls are there */ });
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Showcase videos" data-testid="showcase"
      className="fixed inset-0 z-[60] bg-black flex flex-col items-center p-3 overflow-auto">
      <div className="w-full max-w-6xl flex items-center justify-between mb-2">
        <h2 className="font-display text-xl text-gold-400">Showcase: {v.title}</h2>
        <div className="flex gap-2">
          <button data-testid="showcase-sound" aria-pressed={soundOn}
            onClick={() => { const on = !soundOn; setSoundOn(on); if (ref.current) ref.current.muted = !on; }}
            className={`px-4 py-2 rounded-md text-sm ${soundOn ? 'bg-gold-400 text-ink-950 font-semibold' : 'bg-ink-800 text-ink-50'}`}>
            {soundOn ? 'Sound off' : 'Sound on'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-md text-sm bg-ink-800 text-ink-50">Close</button>
        </div>
      </div>
      <video ref={ref} key={v.id} src={videoSrc(v)} poster={posterSrc(v)} controls playsInline preload="auto"
        muted={!soundOn} onVolumeChange={(e) => setSoundOn(!e.currentTarget.muted)}
        data-testid="showcase-video" className="w-full max-w-6xl max-h-[60vh] rounded-lg bg-black"
        onEnded={() => setI((n) => (n + 1) % SHOWCASE_VIDEOS.length)} />
      <p className="text-sm text-ink-200 mt-2 max-w-6xl w-full">{v.blurb}</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 w-full max-w-6xl">
        {SHOWCASE_VIDEOS.map((x, n) => (
          <button key={x.id} onClick={() => setI(n)} aria-pressed={n === i} data-testid={`showcase-${x.id}`}
            className={`rounded-lg overflow-hidden border text-left ${n === i ? 'border-gold-400' : 'border-ink-700 hover:border-ink-400'}`}>
            <img src={posterSrc(x)} alt="" className="w-full aspect-video object-cover" />
            <span className={`block px-2 py-1.5 text-sm ${n === i ? 'bg-gold-400 text-ink-950 font-semibold' : 'bg-ink-900 text-ink-50'}`}>{n + 1}. {x.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Mounts the player when the header "Showcase" button fires the open event. */
export function ShowcaseGate() {
  const [start, setStart] = useState<number | null>(null);   // null = closed; otherwise the video to open on
  useEffect(() => {
    const on = (e: Event) => { const n = (e as CustomEvent<number>).detail; setStart(typeof n === 'number' ? n : 0); };
    window.addEventListener(SHOWCASE_OPEN_EVENT, on);
    return () => window.removeEventListener(SHOWCASE_OPEN_EVENT, on);
  }, []);
  return start !== null ? <ShowcasePlayer key={start} start={start} onClose={() => setStart(null)} /> : null;
}

/** Opens the showcase player on one video (index into SHOWCASE_VIDEOS). */
export const openShowcase = (n = 0) => window.dispatchEvent(new CustomEvent(SHOWCASE_OPEN_EVENT, { detail: n }));
