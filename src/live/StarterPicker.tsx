import { useState } from 'react';
import { Panel } from '../studio/Media';
import { useStudio } from '../studio/state';
import { STARTER_FIELDS } from './starterFields';
import { STARTER_PACKS, findStarter } from './starters';

/** Live Format step: two pick lists of ready-made ideas. Picking one fills the script and the scene description. */
export function StarterPicker() {
  const { s, d } = useStudio();
  const [done, setDone] = useState<string | null>(null);
  const pick = (id: string) => {
    const st = findStarter(id);
    if (!st) return;
    d({ t: 'script', text: st.script });
    d({ t: 'sceneDraft', text: st.scene, fields: STARTER_FIELDS[st.id] });
    setDone(st.label);
  };
  return (
    <Panel title="Starter ideas (optional)">
      <p className="text-xs text-ink-400 mb-3">Pick one to fill your script and your scene description for this format. You can change both afterwards.</p>
      <div className="grid sm:grid-cols-2 gap-3">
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
      {done && <p role="status" className="text-xs text-ok mt-2">Filled with "{done}". Edit the script in Voice, and press Generate scene below.</p>}
    </Panel>
  );
}
