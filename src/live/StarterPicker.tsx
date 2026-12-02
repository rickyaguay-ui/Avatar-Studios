import { useState } from 'react';
import { Panel } from '../studio/Media';
import { useStudio } from '../studio/state';
import { ANCHOR_ROLES, applyNames } from './anchors';
import { MyPresentation } from './MyPresentation';
import { PERSONAL_STARTERS, findPersonal, personalNeeds } from './personal';
import { SHOWCASE, SHOWCASE_IDS, type ShowcaseId } from './showcase';
import { STARTER_FIELDS } from './starterFields';
import { STARTER_PACKS, findStarter } from './starters';

/** Live Format step: pick lists of ready-made ideas. Picking one fills the script and the scene (as blanks you can change).
 *  "My presentation" are the personal starters: each one is ONE generation that uses your anchor photos. */
export function StarterPicker() {
  const { s, d } = useStudio();
  const [done, setDone] = useState<string | null>(null);
  const [needs, setNeeds] = useState<string | null>(null);
  const pick = (id: string) => {
    const st = findStarter(id);
    if (!st) return;
    d({ t: 'script', text: st.script });
    d({ t: 'sceneDraft', text: st.scene, fields: STARTER_FIELDS[st.id] });
    setDone(st.label); setNeeds(null);
  };
  const pickPersonal = (id: string) => {
    if (id.startsWith('deck:')) { d({ t: 'showcaseSel', id: id.slice(5) as ShowcaseId }); setDone(null); setNeeds(null); return; } // a slideshow: its card opens below
    const p = findPersonal(id);
    if (!p) return;
    d({ t: 'script', text: applyNames(p.narration, s.names) });
    d({ t: 'sceneDraft', text: p.sentence, fields: p.fields });
    setDone(p.label);
    const missing = personalNeeds(p).filter((r) => !s.anchors[r]).map((r) => ANCHOR_ROLES.find((x) => x.id === r)!.label);
    setNeeds(missing.length ? `Add the ${missing.join(', ')} photo${missing.length > 1 ? 's' : ''} in the Anchor photos bar at the top to put them in the picture. Until then a plain stand-in is used.` : null);
  };
  return (
    <Panel title="Starter ideas (optional)">
      <p className="text-xs text-ink-400 mb-3">Pick one to fill your narration script and the scene blanks for this format. You can change both afterwards.</p>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1 text-sm text-ink-50 font-semibold">
          My presentation
          <select value="" onChange={(e) => pickPersonal(e.target.value)} aria-label="My presentation starter ideas" data-testid="starter-personal"
            className="bg-ink-800 border border-gold-700 rounded px-3 py-2 text-sm text-ink-50 font-normal">
            <option value="" disabled>Choose a starter...</option>
            <optgroup label="Slideshow: anchor photo to fantasy">
              {SHOWCASE_IDS.map((id) => <option key={id} value={`deck:${id}`}>{SHOWCASE[id].option}</option>)}
            </optgroup>
            <optgroup label="One picture each">
              {PERSONAL_STARTERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </optgroup>
          </select>
          <span className="text-[11px] text-ink-400 font-normal">Personal: a slideshow that takes your photo to fantasy in one click, or one picture each for your professor, you, Rose State and the project.</span>
        </label>
        {STARTER_PACKS.map((p) => (
          <label key={p.id} className="flex flex-col gap-1 text-sm text-ink-50 font-semibold">
            {p.name}
            <select value="" onChange={(e) => pick(e.target.value)} aria-label={`${p.name} starter ideas`} data-testid={`starter-${p.id}`}
              className="bg-ink-800 border border-ink-600 rounded px-3 py-2 text-sm text-ink-50 font-normal">
              <option value="" disabled>Choose an idea...</option>
              {p.byFormat[s.format].map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
            <span className="text-[11px] text-ink-400 font-normal">{p.blurb}</span>
          </label>
        ))}
      </div>
      {done && <p role="status" className="text-xs text-ok mt-2" data-testid="starter-done">Filled with "{done}". The blanks are in the Scene panel below; the narration is in the Voice step. Press Generate scene.</p>}
      {needs && <p role="status" className="text-xs text-warn mt-1" data-testid="starter-needs">{needs}</p>}
      <MyPresentation />
    </Panel>
  );
}
