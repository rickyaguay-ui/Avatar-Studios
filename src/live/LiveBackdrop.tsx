import { useEffect, useRef, useState } from 'react';
import { provider } from '../services/provider';
import { Button, Img, Panel } from '../studio/Media';
import { useStudio } from '../studio/state';
import { STARTER_BACKDROPS } from '../studio/starterAssets';
import { BlanksForm } from './BlanksForm';
import { useDictation } from './dictation';
import { ImageEditor } from './ImageEditor';
import { generateFirst, type ImageApi } from './imageActions';
import { newSeed, parseText, type Fields } from './promptRecord';
import { SCENE_CHIPS, cropToWidescreen } from './scene';
import { isEmptyBlanks, sceneRecordFromBlanks } from './templates';

/** Live-mode scene panel: ONE generation for the whole picture. Say it in your own words (typed or spoken) and the fixed-rule parser
 *  fills the blanks, or fill the blanks yourself; people come from your anchor photos ({me}, {professor}), the place from {place}.
 *  Then edit the result with the prompt fields, the Edit button and the refiners. Used in Format, Avatar and Preview. */
export const GENERATE_SCENE_EVENT = 'avatar-studios-generate-scene';

export function LiveBackdropPanel() {
  const { s, d } = useStudio();
  const text = s.sceneDraft;
  const setText = (v: string | ((p: string) => string)) => d({ t: 'sceneDraft', text: typeof v === 'function' ? v(s.sceneDraft) : v });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dict = useDictation((t) => setText((p) => ((p.trim() ? p.trimEnd() + ' ' : '') + t).slice(0, 400)));
  const ai = !!s.backdropPrompt;
  // The blanks are either what you filled in, or what the parser makes of your words (shown live, so nothing is hidden).
  const blanks: Partial<Fields> = s.sceneFields ?? parseText('scene', text).fields;

  const generate = async () => {
    if (isEmptyBlanks(blanks)) { setMsg('Describe the picture first, fill in the blanks, or pick a starter.'); return; }
    if (!provider.generateImage) { setMsg('Scene generation is not available here.'); return; }
    setBusy(true); setMsg(null);
    const { record, refs } = sceneRecordFromBlanks(blanks, s.anchors, s.anchorOn, newSeed(), s.anchorNotes);
    const r = await generateFirst(provider as unknown as ImageApi, 'scene', record, cropToWidescreen, refs);
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return; }
    d({ t: 'imgGen', kind: 'scene', version: { ...r.version, id: 0 } });
  };
  // The side tray's "Generate scene" shortcut: scroll here and press Generate.
  const panelRef = useRef<HTMLDivElement>(null);
  const genRef = useRef(generate); genRef.current = generate;
  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => {
    const on = () => { panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (!busyRef.current) void genRef.current(); };
    window.addEventListener(GENERATE_SCENE_EVENT, on);
    return () => window.removeEventListener(GENERATE_SCENE_EVENT, on);
  }, []);

  return (
    <div ref={panelRef}>
    <Panel title="Scene: one generation">
      <p className="text-xs text-ink-400 mb-3">
        The whole picture comes from one generation: the people (from your anchor photos), the place and the look together. Say it in your own words and the blanks fill in,
        or fill in the blanks yourself.
      </p>
      <label className="flex flex-col gap-1 text-sm text-ink-50 font-semibold">
        Describe your scene
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 400))} rows={3} spellCheck lang="en-US" autoCapitalize="sentences"
          placeholder="Where is your avatar? Example: a quiet beekeeping yard at golden hour with wildflowers."
          className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50 font-normal" />
      </label>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        {dict.supported && <Button onClick={dict.toggle}>{dict.listening ? 'Stop mic' : 'Mic: speak your scene'}</Button>}
        <Button onClick={() => setText('')} disabled={!text && !s.sceneFields}>Clear</Button>
        {dict.listening && <span role="status" className="text-xs text-gold-300">Listening... speak now.</span>}
        <span className="text-xs text-ink-400">{text.length} / 400</span>
      </div>
      {dict.error && <p role="alert" className="text-sm text-warn mt-1">{dict.error}</p>}
      <div className="flex flex-wrap gap-1.5 mt-3" role="group" aria-label="Quick scenes">
        {SCENE_CHIPS.map((c) => (
          <button key={c.label} onClick={() => setText(c.text)}
            className="px-2.5 py-1 rounded-full text-xs border border-ink-600 text-ink-200 hover:bg-ink-800 hover:border-gold-500">{c.label}</button>
        ))}
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-sm font-semibold text-ink-50">Fill in the blanks <span className="text-[11px] font-normal text-ink-400">{s.sceneFields ? '(your edits)' : '(made from your words)'}</span></span>
          {s.sceneFields && <button className="text-[11px] underline text-ink-200" onClick={() => d({ t: 'sceneFields', fields: null })}>Fill them from my words again</button>}
        </div>
        <BlanksForm value={blanks} onChange={(next) => d({ t: 'sceneFields', fields: next })} idPrefix="scene" />
      </div>

      <div className="flex items-center gap-3 mt-4">
        <Button primary disabled={busy} onClick={generate}>{busy ? 'Generating...' : s.images.scene ? 'Generate a new scene' : 'Generate scene'}</Button>
        <span className="text-xs text-ink-400">Widescreen, takes a few seconds.</span>
      </div>
      {msg && <p role="alert" className="text-sm text-warn mt-2">{msg}</p>}

      {s.images.scene && <div className="mt-4"><ImageEditor kind="scene" /></div>}
      {ai && s.backdrop && (
        <p className="text-xs text-gold-300 mt-2">AI scene in use: {s.backdropPrompt}</p>
      )}
      {ai && s.backdrop && <p className="text-xs text-ink-400 mt-1">Name, save or share it in the Export step.</p>}

      <details className="mt-4" open={!ai}>
        <summary className="text-xs text-ink-400 cursor-pointer">Preloaded backdrops (fallback)</summary>
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2 mt-2" role="group" aria-label="Preloaded backdrops">
          {STARTER_BACKDROPS.map((b) => {
            const on = !ai && s.backdrop === b.url;
            return (
              <button key={b.id} onClick={() => d({ t: 'backdrop', url: b.url })} aria-pressed={on} title={b.name}
                className={`rounded-md overflow-hidden border ${on ? 'border-gold-400' : 'border-ink-700 hover:border-ink-500'}`}>
                <Img src={b.url} alt={b.name} className="w-full aspect-video object-cover bg-ink-800" />
                <div className="text-[10px] text-ink-200 py-1 text-center">{b.name}</div>
              </button>
            );
          })}
        </div>
        {s.backdrop && !ai && <Button className="mt-3" onClick={() => d({ t: 'backdrop', url: null })}>Use the default backdrop</Button>}
      </details>
    </Panel>
    </div>
  );
}
