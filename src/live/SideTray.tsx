import { useEffect, useState } from 'react';
import { useStudio } from '../studio/state';
import { ANCHOR_ROLES } from './anchors';
import { GENERATE_SCENE_EVENT } from './LiveBackdrop';
import { INTRO_REPLAY_EVENT } from './LiveIntro';
import { SHOWCASE_VIDEOS, openShowcase } from './ShowcaseVideos';
import { LIVE_STEPS } from './steps';

// Live-only side tray: a thin tab on the right that opens a column of shortcuts. The pencil turns on edit mode:
// show or hide each shortcut and drag (or use the arrows) to reorder. The layout is remembered on this computer only.
export const TRAY_KEY = 'avatar-studios-tray';
const SCENE_STEPS = new Set(['format', 'avatar', 'preview']);   // steps that show the Scene panel

export interface TrayLayout { order: string[]; hidden: string[] }
export interface Shortcut { id: string; label: string; group: string }

export const SHORTCUTS: Shortcut[] = [
  ...LIVE_STEPS.map((st, i) => ({ id: `step-${st.id}`, label: `${i + 1}. ${st.label}`, group: 'Steps' })),
  { id: 'intro', label: 'Full intro', group: 'Play' },
  ...SHOWCASE_VIDEOS.map((v) => ({ id: `showcase-${v.id}`, label: v.title, group: 'Play' })),
  { id: 'generate-scene', label: 'Generate scene', group: 'Tools' },
  { id: 'clear-anchors', label: 'Clear anchor photos', group: 'Tools' },
  { id: 'fullscreen', label: 'Fullscreen', group: 'Tools' },
];
const IDS = SHORTCUTS.map((s) => s.id);

/** Fills in the stored layout: unknown ids are dropped, new shortcuts are added at the end, so updates never lose anything. */
export function normalizeLayout(raw: unknown): TrayLayout {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TrayLayout>;
  const order = (Array.isArray(r.order) ? r.order : []).filter((id, i, a) => IDS.includes(id) && a.indexOf(id) === i);
  for (const id of IDS) if (!order.includes(id)) order.push(id);
  const hidden = (Array.isArray(r.hidden) ? r.hidden : []).filter((id) => IDS.includes(id));
  return { order, hidden };
}
export const moveItem = (order: string[], from: number, to: number): string[] => {
  if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return order;
  const next = [...order]; const [x] = next.splice(from, 1); next.splice(to, 0, x); return next;
};
const load = (): TrayLayout => { try { return normalizeLayout(JSON.parse(localStorage.getItem(TRAY_KEY) ?? 'null')); } catch { return normalizeLayout(null); } };
const save = (l: TrayLayout) => { try { localStorage.setItem(TRAY_KEY, JSON.stringify(l)); } catch { /* private mode: layout lasts this visit only */ } };

export function SideTray() {
  const { s, d } = useStudio();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [layout, setLayout] = useState<TrayLayout>(load);
  const [drag, setDrag] = useState<number | null>(null);
  const update = (l: TrayLayout) => { setLayout(l); save(l); };

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setEdit(false); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  const run = (id: string) => {
    if (id.startsWith('step-')) d({ t: 'step', step: id.slice(5) as never });
    else if (id === 'intro') window.dispatchEvent(new Event(INTRO_REPLAY_EVENT));
    else if (id.startsWith('showcase-')) openShowcase(SHOWCASE_VIDEOS.findIndex((v) => `showcase-${v.id}` === id));
    else if (id === 'generate-scene') {
      if (SCENE_STEPS.has(s.step)) window.dispatchEvent(new Event(GENERATE_SCENE_EVENT));
      else { d({ t: 'step', step: 'format' }); setTimeout(() => window.dispatchEvent(new Event(GENERATE_SCENE_EVENT)), 150); }
    }
    else if (id === 'clear-anchors') ANCHOR_ROLES.forEach((r) => d({ t: 'anchor', role: r.id, url: null }));
    else if (id === 'fullscreen') {
      if (document.fullscreenElement) void document.exitFullscreen?.();
      else void document.documentElement.requestFullscreen?.().catch(() => { /* not allowed here */ });
    }
  };

  const byId = (id: string) => SHORTCUTS.find((x) => x.id === id)!;
  const shown = layout.order.filter((id) => !layout.hidden.includes(id));

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} data-testid="tray-tab" aria-label="Open tools tray"
        className="fixed right-0 top-1/2 -translate-y-1/2 z-40 rounded-l-lg bg-gold-400 text-ink-950 text-xs font-semibold px-1.5 py-3 shadow-lg [writing-mode:vertical-rl]">
        Tools
      </button>
    );
  }
  return (
    <aside aria-label="Tools tray" data-testid="tray" className="fixed right-0 top-0 bottom-0 z-40 w-64 bg-ink-900 border-l border-ink-700 shadow-2xl flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-ink-700">
        <span className="font-display text-gold-400">Tools</span>
        <div className="flex gap-1">
          <button onClick={() => setEdit(!edit)} data-testid="tray-edit" aria-pressed={edit} title={edit ? 'Done editing' : 'Edit shortcuts'}
            className={`px-2 py-1 rounded text-sm ${edit ? 'bg-gold-400 text-ink-950 font-semibold' : 'text-ink-200 hover:bg-ink-800'}`}>{edit ? 'Done' : '✎'}</button>
          <button onClick={() => { setOpen(false); setEdit(false); }} aria-label="Close tools tray" className="px-2 py-1 rounded text-sm text-ink-200 hover:bg-ink-800">✕</button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-2">
        {edit ? (
          <>
            <p className="text-[11px] text-ink-400 px-1 pb-2">Tick to show, drag or use the arrows to reorder. Saved on this computer.</p>
            <ul className="flex flex-col gap-1">
              {layout.order.map((id, n) => {
                const on = !layout.hidden.includes(id);
                return (
                  <li key={id} draggable onDragStart={() => setDrag(n)} onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (drag !== null) update({ ...layout, order: moveItem(layout.order, drag, n) }); setDrag(null); }}
                    data-testid={`tray-row-${id}`} className={`flex items-center gap-2 rounded-md px-2 py-1 bg-ink-800 cursor-grab ${drag === n ? 'opacity-50' : ''}`}>
                    <input type="checkbox" checked={on} aria-label={`Show ${byId(id).label}`}
                      onChange={() => update({ ...layout, hidden: on ? [...layout.hidden, id] : layout.hidden.filter((h) => h !== id) })} />
                    <span className={`flex-1 text-sm ${on ? 'text-ink-50' : 'text-ink-400 line-through'}`}>{byId(id).label}</span>
                    <button onClick={() => update({ ...layout, order: moveItem(layout.order, n, n - 1) })} disabled={n === 0} aria-label="Move up" className="text-ink-400 disabled:opacity-30">▲</button>
                    <button onClick={() => update({ ...layout, order: moveItem(layout.order, n, n + 1) })} disabled={n === layout.order.length - 1} aria-label="Move down" className="text-ink-400 disabled:opacity-30">▼</button>
                  </li>
                );
              })}
            </ul>
            <button onClick={() => update(normalizeLayout(null))} className="mt-3 text-xs text-ink-400 underline">Reset to default</button>
          </>
        ) : (
          <ul className="flex flex-col gap-1">
            {shown.map((id) => (
              <li key={id}>
                <button onClick={() => run(id)} data-testid={`tray-${id}`}
                  className={`w-full text-left px-3 py-2 rounded-md text-sm ${id === `step-${s.step}` ? 'bg-gold-400 text-ink-950 font-semibold' : 'text-ink-50 hover:bg-ink-800'}`}>
                  {byId(id).label}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="text-xs text-ink-400 px-2">All shortcuts are hidden. Press ✎ to show some.</li>}
          </ul>
        )}
      </div>
    </aside>
  );
}
