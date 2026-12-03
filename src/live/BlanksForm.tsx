import { useStudio } from '../studio/state';
import { ANCHOR_ROLES, type AnchorRole } from './anchors';
import type { FieldKey, Fields } from './promptRecord';
import { BLANK_DEFS, describeSend } from './templates';

const roleLabel = (r: AnchorRole) => ANCHOR_ROLES.find((x) => x.id === r)!.label;

/** The fill-in-the-blanks form for ONE picture: Who, Doing what, Where, Light, Look, Camera, Mood. Buttons drop an anchor photo's
 *  name ({me}, {professor}, {place}) into a blank. Under it, the exact prompt that will be sent and which photo is which image. */
export function BlanksForm({ value, onChange, idPrefix, defaults }: { value: Partial<Fields>; onChange: (next: Partial<Fields>) => void; idPrefix: string; defaults?: Partial<Fields> }) {
  const { s } = useStudio();
  // `defaults` fill blanks that are empty, for the preview only (for example the deck's locked look)
  const shown: Partial<Fields> = { ...value };
  for (const k of Object.keys(defaults ?? {}) as FieldKey[]) if (!(shown[k] ?? '').trim()) shown[k] = defaults![k];
  const dis = describeSend(shown, s.anchors, s.anchorOn, s.anchorNotes);
  const add = (k: FieldKey, role: AnchorRole) => {
    const cur = (value[k] ?? '').trim();
    onChange({ ...value, [k]: cur ? `${cur} {${role}}` : `{${role}}` });
  };

  return (
    <div className="flex flex-col gap-3" data-testid={`blanks-${idPrefix}`}>
      <div className="grid sm:grid-cols-2 gap-x-3 gap-y-2">
        {BLANK_DEFS.map((def) => (
          <div key={def.key} className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2 min-h-[1.25rem]">
              <label htmlFor={`${idPrefix}-${def.key}`} className="text-[11px] font-semibold text-gold-300">{def.label}</label>
              {def.roles.length > 0 && (
                <span className="flex gap-1">
                  {def.roles.map((r) => (
                    <button key={r} type="button" onClick={() => add(def.key, r)} data-testid={`${idPrefix}-add-${def.key}-${r}`}
                      title={s.anchors[r] ? `Put the ${roleLabel(r)} photo in this blank` : `No ${roleLabel(r)} photo yet: a plain stand-in is used until you add one`}
                      className={`px-1.5 py-0.5 rounded text-[10px] border ${s.anchors[r] ? 'border-gold-700 text-gold-300 hover:bg-ink-800' : 'border-ink-600 text-ink-400 hover:bg-ink-800'}`}>+ {roleLabel(r)}</button>
                  ))}
                </span>
              )}
            </div>
            <input id={`${idPrefix}-${def.key}`} value={value[def.key] ?? ''} onChange={(e) => onChange({ ...value, [def.key]: e.target.value })} placeholder={def.hint}
              className="bg-ink-800 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" />
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-ink-700 bg-ink-800 p-3" data-testid={`send-${idPrefix}`}>
        <div className="text-[11px] font-semibold text-gold-300">What will be sent: one generation</div>
        <p className="text-xs text-ink-50 mt-1 leading-relaxed">{dis.prompt}</p>
        {dis.refs.length > 0 && (
          <ul className="mt-2 text-[11px] text-ink-200 flex flex-wrap gap-x-4 gap-y-0.5" aria-label="Reference images">
            {dis.refs.map((r, i) => <li key={r.role}>Image {i + 1} = {roleLabel(r.role)} photo</li>)}
          </ul>
        )}
        {dis.missing.length > 0 && (
          <p className="text-[11px] text-warn mt-2" role="status">
            No photo yet for: {dis.missing.map(roleLabel).join(', ')}. A plain stand-in is used until you add it in the Anchor photos bar at the top.
          </p>
        )}
        {!s.anchorOn && Object.values(s.anchors).some(Boolean) && (
          <p className="text-[11px] text-warn mt-2" role="status">Anchor photos are switched off in the bar at the top, so none are used.</p>
        )}
      </div>
    </div>
  );
}
