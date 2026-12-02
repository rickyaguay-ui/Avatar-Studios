import { Fragment, useEffect, useRef, useState } from 'react';
import { provider } from '../services/provider';
import { Button } from '../studio/Media';
import { useStudio } from '../studio/state';
import { ANCHOR_ROLES } from './anchors';
import { ExportRow } from './ExportFiles';
import type { ImageApi } from './imageActions';
import { newSeed } from './promptRecord';
import { PPTX_MIME, buildPptx } from './pptx';
import { cropToWidescreen } from './scene';
import { generateSlideImage } from './slideActions';
import { SHOWCASE, SHOWCASE_DECK, SHOWCASE_IDS, SHOWCASE_SLIDE_COUNT, runShowcase, showcasePrompts, showcaseReady, showcaseSlides, showcaseUses, type ShowcaseId } from './showcase';
import { SlidePlayer } from './SlidePlayer';
import { hasAnyContent, type Slide } from './slides';

const stopFlag = { current: false }; // outside the component so "Stop" still works if you leave this screen while a deck is being made
const roleLabel = (r: string) => ANCHOR_ROLES.find((x) => x.id === r)?.label ?? r;

/** "My presentation" slideshows (Format step): pick one, press one button, and the anchor photo becomes a deck that runs from a
 *  real photograph to a fantasy avatar. "Play slide deck" runs it full screen while you explain how it was made. */
export function MyPresentation() {
  const { s, d } = useStudio();
  const sRef = useRef(s);
  sRef.current = s;
  const api = provider as unknown as ImageApi;
  const [playing, setPlaying] = useState<ShowcaseId | null>(null);
  const [secs, setSecs] = useState(8);
  const [note, setNote] = useState<{ text: string; warn?: boolean } | null>(null);
  const [pptx, setPptx] = useState<{ id: ShowcaseId; blob: Blob } | null>(null);
  const [building, setBuilding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = s.showcaseRun;
  const sel = s.showcaseSel;
  const made = (id: ShowcaseId) => s.showcase[id].filter((x) => x.image).length;

  const generate = async (id: ShowcaseId, fresh = false) => {
    const cur = sRef.current;
    if (cur.showcaseRun) return;
    stopFlag.current = false; setNote(null); setPptx(null); setErr(null);
    d({ t: 'showcaseRun', run: { id, done: 0, total: SHOWCASE_SLIDE_COUNT, label: '' } });
    const r = await runShowcase({
      id, slides: cur.showcase[id], anchors: cur.anchors, on: cur.anchorOn, names: cur.names, notes: cur.anchorNotes, api, crop: cropToWidescreen, onlyMissing: !fresh, fresh,
      onSlides: (slides) => d({ t: 'showcase', id, slides }),
      onStep: (p) => d({ t: 'showcaseRun', run: { id, ...p } }),
      shouldStop: () => stopFlag.current,
    });
    d({ t: 'showcaseRun', run: null });
    if (!r.ok) { setNote({ text: r.message, warn: true }); return; }
    const bad = r.failed.length;
    const have = r.slides.filter((x) => x.image).length;
    setNote({
      text: `${have} of ${r.slides.length} pictures ready${r.stopped ? ' (stopped)' : ''}.` +
        (bad ? ` ${r.failed.map((f) => f.caption).join(', ')} failed after three tries: ${r.failed[0].message} Press the button again to retry just those.`
          : have < r.slides.length ? ' Press the button again to make the rest.' : ' Press Play slide deck.'),
      warn: bad > 0,
    });
  };

  const reroll = async (id: ShowcaseId, index: number) => {
    const cur = sRef.current;
    const sl = cur.showcase[id][index];
    if (!sl || cur.showcaseRun) return;
    const ready = showcaseReady(id, cur.anchors, cur.anchorOn);
    if (!ready.ok) { setNote({ text: ready.message, warn: true }); return; }
    setNote(null); setPptx(null);
    d({ t: 'showcaseRun', run: { id, done: 0, total: 1, label: sl.caption } });
    const seed = newSeed();
    const r = await generateSlideImage(api, SHOWCASE_DECK, { scene: sl.scene, seed, fields: sl.fields }, { anchors: cur.anchors, on: cur.anchorOn, notes: cur.anchorNotes }, cropToWidescreen);
    d({ t: 'showcaseRun', run: null });
    if (!r.ok) { setNote({ text: `${sl.caption}: ${r.message}`, warn: true }); return; }
    d({ t: 'showcase', id, slides: sRef.current.showcase[id].map((x, k) => (k === index ? { ...x, image: r.image, seed } : x)) });
  };

  const buildDeck = async (id: ShowcaseId) => {
    const slides = s.showcase[id].filter((x) => x.image);
    if (!slides.length) return;
    setBuilding(true); setErr(null);
    try {
      const blob = await buildPptx(slides.map((x) => ({ image: x.image!, caption: x.caption, narration: x.narration, durationMs: secs * 1000 })), SHOWCASE[id].title);
      setPptx({ id, blob });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The PowerPoint could not be built.');
    }
    setBuilding(false);
  };

  const toEditor = (id: ShowcaseId) => {
    const cur = sRef.current;
    if (hasAnyContent(cur.slides) && !window.confirm('Replace the slides in the Slideshow step?')) return;
    d({ t: 'deck', patch: { style: SHOWCASE_DECK.style, seed: SHOWCASE_DECK.seed, withPerson: false } });
    d({ t: 'slides', slides: cur.showcase[id] });
    d({ t: 'step', step: 'slideshow' });
  };

  const def = sel ? SHOWCASE[sel] : null;
  const slides = sel ? (s.showcase[sel].length ? s.showcase[sel] : showcaseSlides(sel, s.names)) : [];
  const ready = sel ? showcaseReady(sel, s.anchors, s.anchorOn) : null;
  const uses = sel ? showcaseUses(sel) : null;
  const busyHere = !!run && run.id === sel;
  const prompts = sel ? showcasePrompts(slides, s.anchors, s.anchorOn, s.anchorNotes) : [];

  return (
    <div className="mt-5 border-t border-ink-700 pt-4" data-testid="my-presentation">
      <h3 className="font-display text-base text-gold-300">My presentation: from the anchor photo to fantasy</h3>
      <p className="text-xs text-ink-400 mt-1">
        Choose a slideshow in "My presentation" above, then press one button: the anchor photo becomes {SHOWCASE_SLIDE_COUNT} pictures, one generation each, ending in fantasy.
        Then play the deck while you explain how it was made.
      </p>

      <div className="flex flex-wrap items-center gap-2 mt-3" role="group" aria-label="Play slide deck" data-testid="play-row">
        <span className="text-sm font-semibold text-ink-50">Play slide deck:</span>
        {SHOWCASE_IDS.map((id) => (
          <Button key={id} primary={made(id) > 0} disabled={made(id) === 0} onClick={() => setPlaying(id)}
            title={made(id) ? `Play the ${SHOWCASE[id].short.toLowerCase()} slide deck full screen` : 'Generate this deck first'}>
            <span data-testid={`play-${id}`}>▶ {SHOWCASE[id].short} ({made(id)} of {SHOWCASE_SLIDE_COUNT})</span>
          </Button>
        ))}
      </div>

      {sel && def && ready && uses && (
        <div className="rounded-xl border border-gold-700 bg-ink-800 p-4 mt-4" data-testid={`showcase-card-${sel}`}>
          <h4 className="font-display text-base text-gold-300">{def.title}</h4>
          <p className="text-xs text-ink-400 mt-1">{def.blurb}</p>
          <p className={`text-xs mt-2 ${ready.ok ? 'text-ok' : 'text-warn'}`} role="status" data-testid="showcase-needs">
            {ready.ok
              ? `Uses your ${roleLabel(def.role)} photo${ready.hasPlace ? ' and your Place photo (slide 1)' : '. Add a Place photo in the Anchor photos bar to put Rose State in slide 1'}.`
              : ready.message}
          </p>
          <label className="flex flex-col gap-1 text-[11px] text-ink-400 mt-3">
            Describe {def.role === 'me' ? 'yourself' : 'your professor'} (optional: keeps the likeness)
            <input value={s.anchorNotes[def.role] ?? ''} onChange={(e) => d({ t: 'anchorNote', role: def.role, text: e.target.value })} maxLength={120}
              placeholder="e.g. clean-shaven, short dark hair, blue eyes" data-testid="showcase-note-input"
              className="bg-ink-900 border border-ink-600 rounded px-3 py-1.5 text-sm text-ink-50" />
            <span>Added to the prompt for this photo. Say what the photo shows, for example no beard or no glasses, so the model does not invent them.</span>
          </label>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <Button primary onClick={() => void generate(sel)} disabled={!!run || !ready.ok}>
              <span data-testid="showcase-generate">Generate from the anchor photo</span>
            </Button>
            {busyHere && <Button onClick={() => { stopFlag.current = true; }}>Stop after this one</Button>}
            <Button onClick={() => setPlaying(sel)} disabled={made(sel) === 0}><span data-testid="showcase-play">Play slide deck</span></Button>
            <Button onClick={() => void generate(sel, true)} disabled={!!run || !ready.ok || made(sel) === 0} title="Roll every picture again with new seeds">
              <span data-testid="showcase-fresh">Make every picture new</span>
            </Button>
            <label className="flex items-center gap-1.5 text-xs text-ink-200">
              Seconds per slide
              <select value={secs} onChange={(e) => setSecs(Number(e.target.value))} aria-label="Seconds per slide" data-testid="showcase-secs"
                className="bg-ink-900 border border-ink-600 rounded px-2 py-1 text-xs text-ink-50">
                {[4, 6, 8, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>

          {busyHere && run && (
            <div className="mt-3" role="status" data-testid="showcase-progress">
              <p className="text-xs text-gold-300">Making picture {Math.min(run.done + 1, run.total)} of {run.total}{run.label ? `: ${run.label}` : ''}. Each takes about 10 seconds. You can stay on this screen or look around; it keeps going.</p>
              <div className="h-1.5 rounded-full bg-ink-700 mt-1.5 overflow-hidden"><div className="h-full bg-gold-400" style={{ width: `${Math.round((run.done / Math.max(1, run.total)) * 100)}%` }} /></div>
            </div>
          )}
          {note && <p role={note.warn ? 'alert' : 'status'} className={`text-xs mt-2 ${note.warn ? 'text-warn' : 'text-ok'}`} data-testid="showcase-note">{note.text}</p>}

          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3" aria-label="Pictures in this deck">
            {slides.map((sl, i) => (
              <li key={sl.id} className="flex flex-col gap-1" data-testid={`showcase-tile-${i}`}>
                <div className="relative aspect-video overflow-hidden rounded border border-ink-700 bg-ink-900">
                  {sl.image
                    ? <img src={sl.image} alt={sl.caption} className="absolute inset-0 w-full h-full object-cover" />
                    : <span className="absolute inset-0 grid place-items-center text-[11px] text-ink-400">{busyHere && run && i === run.done ? 'making...' : 'waiting'}</span>}
                  <span className="absolute left-1 top-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white">{i + 1}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-ink-200 flex-1 truncate" title={sl.caption}>{sl.caption}</span>
                  {sl.image && (
                    <button onClick={() => void reroll(sel, i)} disabled={!!run} aria-label={`New picture for ${sl.caption}`} title="Make a new picture for this slide"
                      className="text-xs text-ink-200 hover:text-gold-300 disabled:opacity-40">↻</button>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <Button onClick={() => void buildDeck(sel)} disabled={made(sel) === 0 || building}>{building ? 'Building...' : 'Build PowerPoint (.pptx)'}</Button>
            <Button onClick={() => toEditor(sel)} disabled={made(sel) === 0}>Edit in the Slideshow step</Button>
          </div>
          {err && <p role="alert" className="text-xs text-warn mt-2">{err}</p>}
          {pptx?.id === sel && (
            <ul className="mt-3" aria-label="Built files">
              <ExportRow item={{ id: `showcase-${sel}-pptx`, role: '', label: 'PowerPoint slideshow (fade + auto-advance + talking points in the notes)', blob: pptx.blob, mime: PPTX_MIME }} title={def.title} format="slideshow" />
            </ul>
          )}

          <details className="mt-3" data-testid="showcase-prompts">
            <summary className="text-xs text-gold-300 cursor-pointer">The prompts: what each picture sends (fill in the blanks)</summary>
            <p className="text-[11px] text-ink-400 mt-1">
              Every picture is one generation. The blanks are fixed in order (who, doing what, where, light, look, camera, mood); {uses.required.map(roleLabel).join(', ')} photo
              {uses.optional.length ? ` and ${uses.optional.map(roleLabel).join(', ')} photo` : ''} go in as image 1{uses.optional.length ? ' and image 2' : ''}. Nothing else is sent.
            </p>
            {prompts[0]?.rule && (
              <p className="text-[11px] text-ink-200 mt-2" data-testid="showcase-rule"><span className="text-ink-400">Reference rule sent with slide 1: </span>{prompts[0].rule}</p>
            )}
            <ol className="mt-2 flex flex-col gap-3 text-[11px] text-ink-200">
              {prompts.map((p, i) => (
                <li key={i}>
                  <b className="text-ink-50">{i + 1}. {p.caption}</b> <span className="text-ink-400">({p.refs.length ? `uses ${p.refs.map(roleLabel).join(' + ')}` : 'plain stand-in, no anchor photo'})</span>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-2 mt-1">
                    {p.blanks.map((b) => <Fragment key={b.label}><dt className="text-ink-400">{b.label}</dt><dd>{b.value}</dd></Fragment>)}
                  </dl>
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}

      {playing && (
        <DeckOverlay title={SHOWCASE[playing].title} slides={s.showcase[playing]} secs={secs} anchorUrl={s.anchorOn ? s.anchors[SHOWCASE[playing].role] : null}
          blanks={Object.fromEntries(showcasePrompts(s.showcase[playing], s.anchors, s.anchorOn, s.anchorNotes).map((p, i) => [s.showcase[playing][i].id, p.blanks]))}
          onClose={() => setPlaying(null)} />
      )}
    </div>
  );
}

/** Full-screen player for one deck: starts at once, Space pauses, arrows step, Esc closes. The corner photo and the prompt blanks are
 *  drawn over the picture (not baked in), so you can show them while you explain how the deck was made. */
function DeckOverlay({ title, slides, secs, anchorUrl, blanks, onClose }: {
  title: string; slides: Slide[]; secs: number; anchorUrl: string | null; blanks: Record<string, { label: string; value: string }[]>; onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [showAnchor, setShowAnchor] = useState(true);
  const [showBlanks, setShowBlanks] = useState(false);
  const timed = slides.map((x) => ({ ...x, durationMs: secs * 1000, audio: null, audioMs: null }));

  useEffect(() => {
    const el = root.current;
    el?.focus();
    void Promise.resolve(el?.requestFullscreen?.()).catch(() => {});
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) void Promise.resolve(document.exitFullscreen()).catch(() => {});
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-testid="deck-overlay"
      className="fixed inset-0 z-50 flex flex-col bg-black text-ink-50 outline-none">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 border-b border-ink-800">
        <h2 className="font-display text-base text-gold-300 mr-auto">{title}</h2>
        {anchorUrl && (
          <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={showAnchor} onChange={(e) => setShowAnchor(e.target.checked)} data-testid="overlay-anchor" /> Show the anchor photo in the corner</label>
        )}
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={showBlanks} onChange={(e) => setShowBlanks(e.target.checked)} data-testid="overlay-blanks" /> Show the prompt blanks</label>
        <Button onClick={onClose}>Close (Esc)</Button>
      </div>
      <div className="flex-1 min-h-0 grid place-items-center p-4 overflow-auto">
        <div style={{ width: 'min(100%, calc((100vh - 190px) * 16 / 9))' }}>
          <SlidePlayer slides={timed} narrationOn={false} autoPlay keys extra={(sl, i) => (
            <>
              {showAnchor && anchorUrl && i > 0 && (
                <img src={anchorUrl} alt="The anchor photo" className="absolute left-3 top-3 h-[16%] aspect-square rounded-full object-cover border-2 border-gold-400 shadow-lg" style={{ objectPosition: '50% 25%' }} />
              )}
              {showBlanks && blanks[sl.id] && blanks[sl.id].length > 0 && (
                <dl className="absolute right-3 top-3 w-[46%] grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 rounded-md bg-black/75 p-2 text-[clamp(9px,1.05vw,14px)] leading-snug" data-testid="overlay-blanks-panel">
                  {blanks[sl.id].map((b) => <Fragment key={b.label}><dt className="font-semibold text-gold-300">{b.label}</dt><dd className="text-ink-50">{b.value}</dd></Fragment>)}
                </dl>
              )}
            </>
          )} />
        </div>
      </div>
    </div>
  );
}
