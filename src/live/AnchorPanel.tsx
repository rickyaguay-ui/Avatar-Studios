import { useState } from 'react';
import { Button } from '../studio/Media';
import { useStudio } from '../studio/state';
import { ANCHOR_ROLES, anyAnchor, type AnchorRole } from './anchors';
import { dataUrlKb, fileToAnchor } from './anchor';

const PERSON_ROLES: AnchorRole[] = ['me', 'professor', 'extra'];

/** The anchor photo bar, shown at the top of every Live screen. Up to four named photos (me, my professor, a place, an extra) are
 *  the reference images for ONE generation: a template's blanks name the ones they need ({me}, {professor}, {place}).
 *  Each photo is shrunk and re-encoded in the browser, kept only in memory, and sent to the image model only when something is
 *  generated. A permission tick is required for photos of people. */
export function AnchorBar() {
  const { s, d } = useStudio();
  const [pending, setPending] = useState<{ role: AnchorRole; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [over, setOver] = useState<AnchorRole | null>(null);
  const any = anyAnchor(s.anchors);

  const take = async (role: AnchorRole, file: File | undefined | null) => {
    if (!file) return;
    setMsg(null);
    try { setPending({ role, url: await fileToAnchor(file) }); setConsent(false); }
    catch (e) { setPending(null); setMsg(e instanceof Error ? e.message : 'Could not read that photo.'); }
  };
  const use = () => {
    if (!pending) return;
    if (PERSON_ROLES.includes(pending.role) && !consent) return;
    d({ t: 'anchor', role: pending.role, url: pending.url }); setPending(null); setConsent(false);
  };
  const label = (role: AnchorRole) => ANCHOR_ROLES.find((r) => r.id === role)!.label;

  return (
    <section aria-label="Anchor photos" data-testid="anchor-bar" className="mb-5 rounded-xl border border-ink-700 bg-ink-900 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-sm font-semibold text-ink-50">Anchor photos <span className="font-normal text-ink-400">(optional)</span></span>
        {any && (
          <label className="flex items-center gap-2 text-sm text-ink-50 sm:ml-auto">
            <input type="checkbox" checked={s.anchorOn} onChange={(e) => d({ t: 'anchorOn', on: e.target.checked })} data-testid="anchor-on" />
            Use them in new generations
          </label>
        )}
      </div>
      <p className="text-[11px] text-ink-400 mt-0.5">
        Up to four photos (you, your professor, a place, an extra) guide ONE picture, so the people and the place come out together in a single generation.
        Photos are shrunk and stripped of camera data in your browser, sent to the image model only when you generate, and never saved.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3" data-testid="anchor-slots">
        {ANCHOR_ROLES.map((r) => {
          const url = s.anchors[r.id];
          return (
            <div key={r.id} data-testid={`anchor-slot-${r.id}`}
              onDragOver={(e) => { e.preventDefault(); setOver(r.id); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); void take(r.id, e.dataTransfer.files?.[0]); }}
              className={`rounded-lg border p-2 flex items-center gap-2 min-h-[3.5rem] ${over === r.id ? 'border-gold-400 bg-ink-800' : url ? 'border-gold-700 bg-ink-800' : 'border-dashed border-ink-600'}`}>
              {url ? (
                <>
                  <img src={url} alt={`${r.label} anchor photo`} className="w-11 h-11 rounded-md object-cover border border-ink-700 shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-ink-50">{r.label}</span>
                    <span className="text-[10px] text-ink-400">{dataUrlKb(url)} KB</span>
                    <span className="flex gap-2 text-[10px]">
                      <label className="underline text-ink-200 cursor-pointer focus-within:ring-1 focus-within:ring-gold-400">Change
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Change the ${r.label} photo`}
                          onChange={(e) => { void take(r.id, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      <button className="underline text-ink-200" onClick={() => d({ t: 'anchor', role: r.id, url: null })} aria-label={`Remove the ${r.label} photo`}>Remove</button>
                    </span>
                  </div>
                </>
              ) : (
                <label className="flex-1 cursor-pointer text-center text-xs text-ink-200 hover:text-gold-300 focus-within:ring-1 focus-within:ring-gold-400 rounded py-1.5">
                  <span className="font-semibold block">+ {r.label}</span>
                  <span className="text-[10px] text-ink-400">{r.add}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-testid={`anchor-input-${r.id}`} aria-label={r.add}
                    onChange={(e) => { void take(r.id, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
              )}
            </div>
          );
        })}
      </div>

      {pending && (
        <div className="flex flex-col sm:flex-row gap-4 items-start mt-3 rounded-lg border border-gold-700 bg-ink-800 p-3" data-testid="anchor-pending">
          <img src={pending.url} alt={`The ${label(pending.role)} photo you chose`} className="w-24 rounded-lg border border-ink-700" />
          <div className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-ink-50">Use this as the {label(pending.role)} photo?</span>
            {PERSON_ROLES.includes(pending.role) ? (
              <label className="flex items-start gap-2 text-sm text-ink-50">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" data-testid="anchor-consent" />
                <span>I am in this photo, or the person in it said I can use it. I understand the result is an AI picture and may not look exactly like them.</span>
              </label>
            ) : (
              <span className="text-xs text-ink-400">It will be used as the real setting, so buildings and surroundings keep their look.</span>
            )}
            <div className="flex gap-2">
              <Button primary disabled={PERSON_ROLES.includes(pending.role) && !consent} onClick={use}>Use this photo</Button>
              <Button onClick={() => { setPending(null); setConsent(false); }}>Cancel</Button>
            </div>
          </div>
        </div>
      )}

      <details className="mt-3">
        <summary className="text-[11px] text-ink-400 cursor-pointer">Names used in the narration</summary>
        <div className="grid sm:grid-cols-2 gap-2 mt-2 max-w-xl">
          <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">My name
            <input value={s.names.me} onChange={(e) => d({ t: 'names', patch: { me: e.target.value.slice(0, 40) } })} data-testid="name-me"
              className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" /></label>
          <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">Professor
            <input value={s.names.professor} onChange={(e) => d({ t: 'names', patch: { professor: e.target.value.slice(0, 40) } })} data-testid="name-professor"
              className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" /></label>
        </div>
        <p className="text-[10px] text-ink-400 mt-1">Applied when you load a starter. Type, for example, "Professor" plus his last name.</p>
      </details>
      <details className="mt-2" data-testid="anchor-notes">
        <summary className="text-[11px] text-ink-400 cursor-pointer">Describe the photos (optional: keeps the likeness)</summary>
        <div className="grid sm:grid-cols-3 gap-2 mt-2">
          {(['me', 'professor', 'place'] as const).map((r) => (
            <label key={r} className="text-[11px] text-ink-400 flex flex-col gap-0.5">{label(r)}
              <input value={s.anchorNotes[r] ?? ''} onChange={(e) => d({ t: 'anchorNote', role: r, text: e.target.value })} maxLength={120} data-testid={`note-${r}`}
                placeholder={r === 'place' ? 'e.g. curved glass front, blue sign' : 'e.g. clean-shaven, short dark hair'}
                className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" /></label>
          ))}
        </div>
        <p className="text-[10px] text-ink-400 mt-1">Added to the prompt for that photo. Say what the photo shows (no beard, no glasses) so the model does not invent it.</p>
      </details>
      {msg && <p role="alert" className="text-sm text-warn mt-2">{msg}</p>}
    </section>
  );
}
