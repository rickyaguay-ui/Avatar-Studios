import { useEffect, useRef, useState } from 'react';
import { provider } from '../services/provider';
import { Button, Panel } from '../studio/Media';
import { useStudio } from '../studio/state';
import { ELEVEN_VOICES } from '../studio/voices';
import { ExportRow } from './ExportFiles';
import type { ImageApi } from './imageActions';
import { newSeed } from './promptRecord';
import { buildImageZip, buildPptx, PPTX_MIME } from './pptx';
import { cropToWidescreen } from './scene';
import { SlideCard } from './SlideCard';
import { ANCHOR_ROLES, anyAnchor, applyNames, primaryPerson } from './anchors';
import { audioDurationMs, generateNarration, generateSlideImage, narrationChars, planSlide, type SpeakApi } from './slideActions';
import { SlidePlayer } from './SlidePlayer';
import { recordSlideshow } from './slideVideo';
import {
  MAX_SLIDES, STARTER_DECKS, STYLE_CHOICES, addSlide, hasAnyContent, moveSlide, newSlide, removeSlide, runSequential,
  slideSeed, slideTimeMs, slidesFromOutline, templateOutline, updateSlide, type OutlineItem, type Slide,
} from './slides';

const AUDIENCES = ['my classmates', 'my professor', 'a general audience'];
const TONES = ['warm and personal', 'confident and clear', 'playful and fun'];

interface BuiltFiles { pptx?: Blob; zip?: Blob; video?: { blob: Blob; mime: string } }

/** Live-mode Slideshow step: build a deck of generated pictures (optionally anchored to an uploaded photo), add narration,
 *  play it, and export it as a PowerPoint file, a video, or the pictures. */
export function SlideshowStep() {
  const { s, d } = useStudio();
  const { slides, deck } = s;
  const ctx = { anchors: s.anchors, on: s.anchorOn, notes: s.anchorNotes };
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const stop = useRef(false);

  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [voiceBusy, setVoiceBusy] = useState<Record<string, boolean>>({});
  const [videoBusy, setVideoBusy] = useState<Record<string, boolean>>({});
  const [slideVideos, setSlideVideos] = useState<Record<string, string>>({});
  const [geminiOn, setGeminiOn] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState<{ what: string; done: number; total: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [narrationOn, setNarrationOn] = useState(true);

  useEffect(() => {
    provider.getIntegrationStatus().then((r) => { if (r.ok) setGeminiOn(!!r.data.gemini); }).catch(() => {});
  }, []);

  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState(AUDIENCES[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [count, setCount] = useState(6);
  const [outlineBusy, setOutlineBusy] = useState(false);
  const [outlineMsg, setOutlineMsg] = useState<{ text: string; warn?: boolean } | null>(null);

  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<BuiltFiles>({});
  const [exporting, setExporting] = useState<'pptx' | 'video' | 'zip' | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [videoProg, setVideoProg] = useState<{ e: number; t: number } | null>(null);
  const stopVideo = useRef(false);

  useEffect(() => { setFiles({}); }, [slides, narrationOn]); // a built file is only valid for the slides it was built from

  const setSlides = (next: Slide[]) => { slidesRef.current = next; d({ t: 'slides', slides: next }); };
  const patch = (id: string, p: Partial<Slide>) => setSlides(updateSlide(slidesRef.current, id, p));
  const voice = ELEVEN_VOICES.find((v) => (s.voiceId ? v.id === s.voiceId : v.host === s.host));

  /* ---------------- outline: starter decks, the AI writer, the fixed template ---------------- */
  const load = (items: OutlineItem[], style?: string) => {
    if (hasAnyContent(slidesRef.current) && !window.confirm('Replace your current slides?')) return false;
    const nextDeck = style ? { ...deck, style } : deck;
    if (style) d({ t: 'deck', patch: { style } });
    setFiles({}); setErrors({});
    setSlides(slidesFromOutline(items, nextDeck));
    return true;
  };
  const pickStarter = (id: string) => {
    const sd = STARTER_DECKS.find((x) => x.id === id);
    if (!sd) return;
    // the names typed in the anchor bar go into the narration lines
    const items = sd.items.map((it) => ({ ...it, narration: applyNames(it.narration, s.names) }));
    if (load(items, sd.style)) setOutlineMsg({ text: `Loaded "${sd.name}". Edit any slide, then generate the pictures.` });
  };
  const writeOutline = async () => {
    if (!topic.trim()) { setOutlineMsg({ text: 'Type what the slideshow is about first.', warn: true }); return; }
    setOutlineBusy(true); setOutlineMsg(null);
    const r = await provider.writeOutline?.({ topic: topic.trim(), audience, tone, count });
    setOutlineBusy(false);
    if (r && r.ok) {
      if (load(r.data.slides)) setOutlineMsg({ text: `Outline written by AI (${r.data.model ?? 'text model'}). Edit anything you like, then generate the pictures.` });
    } else {
      const why = r ? r.message : 'not available here';
      if (load(templateOutline(topic, count))) setOutlineMsg({ text: `The AI outline writer was unavailable (${why}), so I used a fixed outline for your topic. Edit any slide.`, warn: true });
    }
  };

  /* ---------------- pictures ---------------- */
  const genImage = async (id: string, reroll = false): Promise<boolean> => {
    const idx = slidesRef.current.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    const cur = slidesRef.current[idx];
    const seed = reroll || !cur.seed ? (reroll ? newSeed() : slideSeed(deck, idx)) : cur.seed;
    setBusy((b) => ({ ...b, [id]: true })); setErrors((e) => { const { [id]: _, ...rest } = e; return rest; });
    const r = await generateSlideImage(provider as unknown as ImageApi, deck, { scene: cur.scene, seed, fields: cur.fields }, ctx, cropToWidescreen);
    setBusy((b) => ({ ...b, [id]: false }));
    if (!r.ok) { setErrors((e) => ({ ...e, [id]: r.message })); return false; }
    patch(id, { image: r.image, seed });
    return true;
  };
  const genPictures = async (onlyMissing: boolean) => {
    stop.current = false; setNote(null);
    const todo = slidesRef.current.filter((x) => (onlyMissing ? !x.image : true) && x.scene.trim()).map((x) => x.id);
    if (!todo.length) { setNote(onlyMissing ? 'Every slide with a picture description already has a picture.' : 'No slide has a picture description yet.'); return; }
    setBulk({ what: 'pictures', done: 0, total: todo.length });
    let ok = 0;
    await runSequential(todo, async (id) => {
      if (await genImage(id, !onlyMissing)) ok++;
      setBulk((b) => (b ? { ...b, done: b.done + 1 } : b));
    }, () => stop.current);
    setBulk(null);
    setNote(`${ok} of ${todo.length} pictures generated${stop.current ? ' (stopped)' : ''}${ok < todo.length && !stop.current ? '. The slides that failed show why; press their button to try again.' : '.'}`);
  };

  /* ---------------- narration ---------------- */
  const genVoice = async (id: string): Promise<boolean> => {
    const cur = slidesRef.current.find((x) => x.id === id);
    if (!cur) return false;
    setVoiceBusy((b) => ({ ...b, [id]: true })); setErrors((e) => { const { [id]: _, ...rest } = e; return rest; });
    const r = await generateNarration(provider as unknown as SpeakApi, cur.narration, { format: s.format, host: s.host, voiceId: s.voiceId ?? undefined });
    if (!r.ok) { setVoiceBusy((b) => ({ ...b, [id]: false })); setErrors((e) => ({ ...e, [id]: r.message })); return false; }
    const ms = await audioDurationMs(r.data.audioUrl, cur.narration);
    setVoiceBusy((b) => ({ ...b, [id]: false }));
    patch(id, { audio: r.data.audioUrl, audioMs: ms });
    return true;
  };
  const genVideo = async (id: string): Promise<boolean> => {
    const cur = slidesRef.current.find((x) => x.id === id);
    if (!cur?.image || !provider.generateVideo) return false;
    setVideoBusy((b) => ({ ...b, [id]: true }));
    setErrors((e) => { const { [id]: _, ...rest } = e; return rest; });
    const prompt = cur.scene.trim()
      ? `Animate this scene smoothly while preserving the exact person and composition: ${cur.scene.trim()}`
      : 'Animate this scene with smooth, subtle cinematic motion while preserving the exact person and composition.';
    const r = await provider.generateVideo({ prompt, imageUrl: cur.image, aspectRatio: '16:9', resolution: '720p' });
    setVideoBusy((b) => ({ ...b, [id]: false }));
    if (!r.ok) { setErrors((e) => ({ ...e, [id]: r.message })); return false; }
    setSlideVideos((v) => ({ ...v, [id]: r.data.videoUrl }));
    return true;
  };
  const genAllVoices = async () => {
    stop.current = false; setNote(null);
    const todo = slidesRef.current.filter((x) => x.narration.trim()).map((x) => x.id);
    if (!todo.length) { setNote('No slide has narration text yet.'); return; }
    setBulk({ what: 'narration clips', done: 0, total: todo.length });
    let ok = 0;
    await runSequential(todo, async (id) => { if (await genVoice(id)) ok++; setBulk((b) => (b ? { ...b, done: b.done + 1 } : b)); }, () => stop.current);
    setBulk(null);
    setNote(`${ok} of ${todo.length} narration clips made${stop.current ? ' (stopped)' : ''}.`);
  };

  /* ---------------- export ---------------- */
  const ready = slides.filter((x) => x.image);
  const deckTitle = title.trim() || slides[0]?.caption || 'my slideshow';
  const exportSlides = () => ready.map((x) => ({ image: x.image!, caption: x.caption, narration: x.narration, durationMs: slideTimeMs(x, narrationOn) }));
  const runExport = async (kind: 'pptx' | 'zip' | 'video') => {
    setExporting(kind); setExportErr(null); setVideoProg(null); stopVideo.current = false;
    try {
      if (kind === 'pptx') { const blob = await buildPptx(exportSlides(), deckTitle); setFiles((f) => ({ ...f, pptx: blob })); }
      if (kind === 'zip') { const blob = await buildImageZip(exportSlides()); setFiles((f) => ({ ...f, zip: blob })); }
      if (kind === 'video') {
        const out = await recordSlideshow(
          ready.map((x) => ({ image: x.image!, caption: x.caption, durationMs: slideTimeMs(x, narrationOn), audio: narrationOn ? x.audio : null })),
          { onProgress: (e, t) => setVideoProg({ e, t }), shouldStop: () => stopVideo.current },
        );
        setFiles((f) => ({ ...f, video: { blob: out.blob, mime: out.mime } }));
      }
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'The export failed.');
    } finally {
      setExporting(null); setVideoProg(null);
    }
  };
  const totalSec = Math.round(ready.reduce((n, x) => n + slideTimeMs(x, narrationOn), 0) / 1000);
  const hasAudio = slides.some((x) => x.audio);

  return (
    <div className="flex flex-col gap-6" data-testid="slideshow-step">
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Panel title="1. Start your slideshow">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm text-ink-50 font-semibold">
              Starter slideshows
              <select value="" onChange={(e) => pickStarter(e.target.value)} data-testid="deck-starter"
                className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50 font-normal">
                <option value="" disabled>Choose a ready-made outline...</option>
                {STARTER_DECKS.map((sd) => <option key={sd.id} value={sd.id}>{sd.name} ({sd.items.length} slides)</option>)}
              </select>
              <span className="text-[11px] text-ink-400 font-normal">{STARTER_DECKS.map((sd) => `${sd.name}: ${sd.blurb}`).join(' · ')}</span>
            </label>

            <div className="border-t border-ink-700 pt-3 flex flex-col gap-2">
              <label className="flex flex-col gap-1 text-sm text-ink-50 font-semibold">
                Or have the outline written for you
                <input value={topic} onChange={(e) => setTopic(e.target.value.slice(0, 300))} placeholder="What is it about? Example: my AI class project, Avatar Studios" data-testid="outline-topic"
                  className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50 font-normal" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">For
                  <select value={audience} onChange={(e) => setAudience(e.target.value)} className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50">
                    {AUDIENCES.map((a) => <option key={a}>{a}</option>)}</select></label>
                <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">Tone
                  <select value={tone} onChange={(e) => setTone(e.target.value)} className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50">
                    {TONES.map((t) => <option key={t}>{t}</option>)}</select></label>
                <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">Slides
                  <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50">
                    {[4, 5, 6, 7, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              </div>
              <Button onClick={writeOutline} disabled={outlineBusy} className="self-start">{outlineBusy ? 'Writing...' : 'Write the outline'}</Button>
            </div>
            {outlineMsg && <p role={outlineMsg.warn ? 'alert' : 'status'} className={`text-xs ${outlineMsg.warn ? 'text-warn' : 'text-ok'}`} data-testid="outline-msg">{outlineMsg.text}</p>}
          </div>
        </Panel>

        <Panel title="2. Look (locked for every slide)">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Slideshow style">
            {STYLE_CHOICES.map((c) => (
              <button key={c.label} onClick={() => d({ t: 'deck', patch: { style: c.text } })} aria-pressed={deck.style === c.text}
                className={`px-2.5 py-1 rounded-full text-xs border ${deck.style === c.text ? 'border-gold-400 bg-ink-800 text-gold-300' : 'border-ink-600 text-ink-200 hover:bg-ink-800 hover:border-gold-500'}`}>{c.label}</button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-ink-400 mt-3">Style text added to every picture
            <input value={deck.style} onChange={(e) => d({ t: 'deck', patch: { style: e.target.value.slice(0, 200) } })} data-testid="deck-style"
              className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50" />
          </label>
          {anyAnchor(s.anchors) ? (
            <label className="flex items-start gap-2 text-sm text-ink-50 mt-3">
              <input type="checkbox" className="mt-1" checked={deck.withPerson && s.anchorOn} disabled={!s.anchorOn}
                onChange={(e) => d({ t: 'deck', patch: { withPerson: e.target.checked } })} data-testid="deck-person" />
              <span>Put my first person photo in every plain-words slide{!s.anchorOn && <em className="text-ink-400"> (turn on "Use them in new generations" above)</em>}
                <em className="block text-[11px] text-ink-400 not-italic">Slides filled in as blanks choose their own photos with {'{me}'}, {'{professor}'} and {'{place}'}.</em></span>
            </label>
          ) : (
            <p className="text-xs text-ink-400 mt-3">Add anchor photos (the bar at the top of every screen) to put the same people and place in your slides. Without them, slides are generated from the descriptions alone.</p>
          )}
          <p className="text-xs text-ink-400 mt-3">This style is used by every slide whose own Look blank is empty, so the pictures look like one set. "New picture" on a slide re-rolls just that one.</p>
        </Panel>
      </div>

      <Panel title="3. Slides">
        {slides.length === 0 ? (
          <p className="text-sm text-ink-400 rounded-lg border border-dashed border-ink-600 p-4" data-testid="slides-empty">
            No slides yet. Pick a starter slideshow, have the outline written for you, or add a slide by hand.
          </p>
        ) : (
          <ol className="flex flex-col gap-3" aria-label="Slides" data-testid="slides-list">
            {slides.map((sl, i) => (
              <SlideCard key={sl.id} slide={sl} index={i} total={slides.length} busy={!!busy[sl.id]} voiceBusy={!!voiceBusy[sl.id]} error={errors[sl.id] ?? null}
                anchoredWith={planSlide(deck, sl, ctx).refs.map((r) => ANCHOR_ROLES.find((x) => x.id === r.role)!.label)}
                lookDefault={deck.style} onFields={(f) => patch(sl.id, { fields: f })}
                onPatch={(p) => patch(sl.id, p)} onMove={(dir) => setSlides(moveSlide(slidesRef.current, i, dir))} onDelete={() => setSlides(removeSlide(slidesRef.current, sl.id))}
                onImage={() => void genImage(sl.id, !!sl.image)} onVoice={() => void genVoice(sl.id)}
                geminiOn={geminiOn} videoBusy={!!videoBusy[sl.id]} videoUrl={slideVideos[sl.id] ?? null} onVideo={() => void genVideo(sl.id)} />
            ))}
          </ol>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <Button onClick={() => setSlides(addSlide(slidesRef.current, newSlide({ seed: slideSeed(deck, slidesRef.current.length) })))} disabled={slides.length >= MAX_SLIDES}>Add a slide</Button>
          <Button primary onClick={() => void genPictures(true)} disabled={!!bulk || slides.length === 0}>Generate the missing pictures</Button>
          <Button onClick={() => void genPictures(false)} disabled={!!bulk || slides.length === 0}>Make every picture new</Button>
          {bulk && <Button onClick={() => { stop.current = true; }}>Stop after this one</Button>}
          <span className="text-xs text-ink-400">{slides.length} of {MAX_SLIDES} slides · {ready.length} with pictures</span>
        </div>
        {bulk && <p role="status" className="text-xs text-gold-300 mt-2" data-testid="bulk-status">Making {bulk.what}: {bulk.done} of {bulk.total} done. Each takes a few seconds.</p>}
        {note && <p role="status" className="text-xs text-ok mt-2" data-testid="slides-note">{note}</p>}
      </Panel>

      <div className="grid lg:grid-cols-[3fr_2fr] gap-6 items-start">
        <Panel title="4. Play it">
          <SlidePlayer slides={slides} narrationOn={narrationOn} />
          {hasAudio && (
            <label className="flex items-center gap-2 text-xs text-ink-200 mt-3">
              <input type="checkbox" checked={narrationOn} onChange={(e) => setNarrationOn(e.target.checked)} data-testid="narration-on" />
              Play the narration (slides wait for it to finish)
            </label>
          )}
        </Panel>

        <Panel title="Narration">
          <p className="text-xs text-ink-400">
            Voice: <b className="text-ink-50">{voice?.name ?? 'ElevenLabs voice'}</b>. Change it in the Voice step.
            One clip per slide, made from its narration line.
          </p>
          <Button className="mt-3" onClick={() => void genAllVoices()} disabled={!!bulk || narrationChars(slides) === 0}>Make narration for every slide</Button>
          <p className="text-[11px] text-ink-400 mt-2">That sends {narrationChars(slides)} characters to ElevenLabs, which counts against the voice plan. Edit a narration line and its old clip is dropped.</p>
        </Panel>
      </div>

      <Panel title="5. Save and share">
        <label className="flex flex-col gap-1 text-sm text-ink-50 font-semibold max-w-md">
          Slideshow title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={deckTitle} spellCheck lang="en-US"
            className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50 font-normal" />
        </label>
        <p className="text-xs text-ink-400 mt-1 mb-3">{ready.length ? `${ready.length} slides, about ${totalSec} seconds.` : 'Generate at least one picture to export.'} Every file gets its own name, Download, Save as and Share.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button primary disabled={!ready.length || !!exporting} onClick={() => void runExport('pptx')}>{exporting === 'pptx' ? 'Building...' : 'Build PowerPoint (.pptx)'}</Button>
          <Button disabled={!ready.length || !!exporting} onClick={() => void runExport('video')}>{exporting === 'video' ? 'Recording...' : 'Record video'}</Button>
          <Button disabled={!ready.length || !!exporting} onClick={() => void runExport('zip')}>{exporting === 'zip' ? 'Building...' : 'Pictures (.zip)'}</Button>
          {exporting === 'video' && <Button onClick={() => { stopVideo.current = true; }}>Stop recording</Button>}
        </div>
        {exporting === 'video' && videoProg && (
          <p role="status" className="text-xs text-gold-300 mt-2" data-testid="video-progress">
            Recording {Math.round(videoProg.e / 1000)} of {Math.round(videoProg.t / 1000)} seconds. Keep this tab open and in front until it finishes.
          </p>
        )}
        {exportErr && <p role="alert" className="text-sm text-warn mt-2">{exportErr}</p>}
        <ul className="grid lg:grid-cols-2 gap-3 mt-3" aria-label="Built files">
          {files.pptx && <ExportRow item={{ id: 'deck-pptx', role: '', label: 'PowerPoint slideshow (fade + auto-advance + narration in the notes)', blob: files.pptx, mime: PPTX_MIME }} title={deckTitle} format="slideshow" />}
          {files.video && <ExportRow item={{ id: 'deck-video', role: '', label: 'Slideshow video', blob: files.video.blob, mime: files.video.mime }} title={deckTitle} format="slideshow-video" />}
          {files.zip && <ExportRow item={{ id: 'deck-zip', role: '', label: 'Slide pictures and captions', blob: files.zip, mime: 'application/zip' }} title={deckTitle} format="slideshow-pictures" />}
        </ul>
        <p className="text-[11px] text-ink-400 mt-3">The .pptx opens in PowerPoint, Keynote and Google Slides. The video is recorded in real time in this browser, so it takes as long as the slideshow plays.</p>
      </Panel>

      <Button primary className="self-start" onClick={() => d({ t: 'step', step: 'export' })}>Next: Export</Button>
    </div>
  );
}
