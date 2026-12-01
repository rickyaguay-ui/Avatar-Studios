import { useRef, useState } from 'react';
import { Button, Panel } from '../studio/Media';
import { useStudio } from '../studio/state';
import { dataUrlKb, fileToAnchor } from './anchor';

/** Upload one photo to anchor generations to. It is shrunk and re-encoded in the browser, kept only in memory, and sent to the
 *  image model (as "image 1") only when something is generated. A permission tick is required before it can be used. */
export function AnchorPanel() {
  const { s, d } = useStudio();
  const [pending, setPending] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const take = async (file: File | undefined | null) => {
    if (!file) return;
    setMsg(null);
    try { setPending(await fileToAnchor(file)); setConsent(false); }
    catch (e) { setPending(null); setMsg(e instanceof Error ? e.message : 'Could not read that photo.'); }
    if (input.current) input.current.value = '';
  };
  const use = () => { if (pending && consent) { d({ t: 'anchor', url: pending }); setPending(null); setConsent(false); } };

  return (
    <Panel title="Anchor photo (optional)">
      <p className="text-xs text-ink-400 mb-3">
        Upload one photo of a person. Portraits, scenes and slides with a person in them are then generated from it, so they keep the same face.
        The photo is shrunk and stripped of camera data in your browser, is sent to the image model only when you generate, and is never saved.
        Reload the page and it is gone.
      </p>

      {!s.anchor && !pending && (
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files?.[0]); }}
          className={`flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-6 text-center cursor-pointer text-sm ${over ? 'border-gold-400 bg-ink-800' : 'border-ink-600 text-ink-200 hover:border-gold-500'}`}>
          <span className="font-semibold text-ink-50">Choose a photo</span>
          <span className="text-xs text-ink-400">or drop one here. JPEG, PNG or WebP, up to 25 MB.</span>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-testid="anchor-input"
            onChange={(e) => void take(e.target.files?.[0])} />
        </label>
      )}

      {pending && (
        <div className="flex flex-col sm:flex-row gap-4 items-start" data-testid="anchor-pending">
          <img src={pending} alt="The photo you chose" className="w-32 rounded-lg border border-ink-700" />
          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2 text-sm text-ink-50">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" data-testid="anchor-consent" />
              <span>I am in this photo, or the person in it said I can use it. I understand the result is an AI picture and may not look exactly like them.</span>
            </label>
            <div className="flex gap-2">
              <Button primary disabled={!consent} onClick={use}>Use this photo</Button>
              <Button onClick={() => { setPending(null); setConsent(false); }}>Cancel</Button>
            </div>
          </div>
        </div>
      )}

      {s.anchor && (
        <div className="flex flex-col sm:flex-row gap-4 items-start" data-testid="anchor-status">
          <img src={s.anchor} alt="Your anchor photo" className="w-32 rounded-lg border border-gold-700" />
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2 text-ink-50">
              <input type="checkbox" checked={s.anchorOn} onChange={(e) => d({ t: 'anchorOn', on: e.target.checked })} data-testid="anchor-on" />
              Use my photo in new generations
            </label>
            <span className="text-xs text-ink-400">{dataUrlKb(s.anchor)} KB after shrinking. When it is on, the photo decides how the person looks, so the age, skin, hair and build picks are ignored.</span>
            <div className="flex gap-2">
              <Button onClick={() => d({ t: 'anchor', url: null })}>Remove photo</Button>
            </div>
          </div>
        </div>
      )}
      {msg && <p role="alert" className="text-sm text-warn mt-2">{msg}</p>}
    </Panel>
  );
}
