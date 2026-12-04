import { useEffect, useRef, useState } from 'react';
import { INTRO_REPLAY_EVENT, STORYBOARD_OPEN_EVENT } from './LiveIntro';
import { SHOWCASE_VIDEOS, openShowcase } from './ShowcaseVideos';

// Live-only header menu: every piece of preloaded content (intro, showcase videos, storyboard) in one dropdown.
export interface PreloadedItem { id: string; label: string; note: string; open: () => void }

const fire = (name: string) => () => window.dispatchEvent(new Event(name));

export const PRELOADED: { group: string; items: PreloadedItem[] }[] = [
  { group: 'Intro', items: [
    { id: 'intro', label: 'Full intro', note: 'Welcome clips 1-5, then The Deadline', open: fire(INTRO_REPLAY_EVENT) },
  ] },
  { group: 'Showcase videos', items: SHOWCASE_VIDEOS.map((v, n) => ({ id: `showcase-${v.id}`, label: v.title, note: v.blurb, open: () => openShowcase(n) })) },
  { group: 'Slides', items: [
    { id: 'storyboard', label: 'The Deadline storyboard', note: 'The 9 picture slides', open: fire(STORYBOARD_OPEN_EVENT) },
  ] },
];

export function PreloadedMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} data-testid="preloaded-menu"
        className="px-3 py-1.5 rounded-md text-sm font-semibold text-gold-300 hover:text-ink-50">
        Preloaded {open ? '▴' : '▾'}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-1 w-80 z-50 rounded-lg border border-ink-700 bg-ink-900 shadow-xl p-1">
          {PRELOADED.map((g) => (
            <div key={g.group} className="py-1">
              <div className="px-3 pt-1 pb-0.5 text-[11px] uppercase tracking-wider text-ink-400">{g.group}</div>
              {g.items.map((it) => (
                <button key={it.id} role="menuitem" data-testid={`preloaded-${it.id}`} onClick={() => { setOpen(false); it.open(); }}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-ink-800">
                  <span className="block text-sm text-ink-50">{it.label}</span>
                  <span className="block text-[11px] text-ink-400 truncate">{it.note}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
