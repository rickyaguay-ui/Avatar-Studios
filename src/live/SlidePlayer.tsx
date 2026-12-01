import { useEffect, useRef, useState } from 'react';
import { Button } from '../studio/Media';
import { slideTimeMs, type Slide } from './slides';

/** In-app slideshow player: fades between pictures, a slow zoom, the caption as a band at the bottom, optional narration.
 *  It moves on when the narration ends (or after the slide's time), and stops on the last slide. */
export function SlidePlayer({ slides, narrationOn }: { slides: Slide[]; narrationOn: boolean }) {
  const shown = slides.filter((s) => s.image);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const idx = Math.min(i, Math.max(0, shown.length - 1));
  const cur = shown[idx];
  const last = idx >= shown.length - 1;

  useEffect(() => {
    if (!playing || !cur) return;
    let done = false;
    const timers: number[] = [];
    let clip: HTMLAudioElement | null = null;
    const go = () => {
      if (done) return;
      done = true;
      timers.forEach((t) => window.clearTimeout(t));
      if (last) setPlaying(false); else setI(idx + 1);
    };
    const time = slideTimeMs(cur, narrationOn);
    if (narrationOn && cur.audio) {
      clip = new Audio(cur.audio);
      clip.onended = () => { timers.push(window.setTimeout(go, 400)); };
      clip.play().catch(() => { timers.push(window.setTimeout(go, time)); }); // autoplay blocked: just use the timer
      timers.push(window.setTimeout(go, time + 3000));                        // safety net if "ended" never fires
    } else {
      timers.push(window.setTimeout(go, time));
    }
    return () => { done = true; timers.forEach((t) => window.clearTimeout(t)); clip?.pause(); };
  }, [playing, idx, narrationOn, shown.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown.length) {
    return <p className="text-sm text-ink-400 rounded-lg border border-dashed border-ink-600 p-6 text-center" data-testid="player-empty">
      Nothing to play yet. Generate at least one slide picture and it shows up here.
    </p>;
  }
  const time = slideTimeMs(cur, narrationOn);
  const toggle = () => { if (!playing && last) setI(0); setPlaying(!playing); };

  return (
    <div className="flex flex-col gap-3" data-testid="slide-player">
      <div ref={box} className="relative w-full aspect-video overflow-hidden rounded-lg bg-black border border-ink-700">
        <img key={`${cur.id}-${idx}-${playing}`} src={cur.image!} alt={cur.caption || `Slide ${idx + 1}`} className="absolute inset-0 w-full h-full object-cover"
          style={{ animation: playing ? `slidefade .6s ease, slidezoom ${time}ms ease-out forwards` : 'slidefade .6s ease' }} />
        {cur.caption && (
          <div className="absolute inset-x-0 bottom-0 bg-black/55 px-4 py-2 text-center font-display text-lg sm:text-xl font-bold text-gold-300" data-testid="player-caption">{cur.caption}</div>
        )}
        <style>{'@keyframes slidefade{from{opacity:0}to{opacity:1}}@keyframes slidezoom{from{transform:scale(1)}to{transform:scale(1.06)}}'}</style>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }} disabled={idx === 0}>Back</Button>
        <Button primary onClick={toggle}>{playing ? 'Pause' : last && idx > 0 ? 'Replay' : 'Play'}</Button>
        <Button onClick={() => { setPlaying(false); setI(Math.min(shown.length - 1, idx + 1)); }} disabled={last}>Next</Button>
        <Button onClick={() => void box.current?.requestFullscreen?.()}>Full screen</Button>
        <span className="text-xs text-ink-400">Slide {idx + 1} of {shown.length}{narrationOn && cur.audio ? ' · narrated' : ''}</span>
      </div>
      <div className="flex gap-1" aria-hidden>
        {shown.map((s, n) => <button key={s.id} onClick={() => { setPlaying(false); setI(n); }} tabIndex={-1} className={`h-1.5 flex-1 rounded-full ${n <= idx ? 'bg-gold-400' : 'bg-ink-700'}`} />)}
      </div>
    </div>
  );
}
