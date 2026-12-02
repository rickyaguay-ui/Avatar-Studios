// The template engine in one place: the seven blanks a human can fill in, how the blanks become ONE record and ONE prompt, and a
// plain description of what will be sent. Messy words are parsed into the blanks by the fixed-rule parser (promptRecord.parseText);
// the blanks name anchor photos with {me}, {professor}, {place}, {extra}; the prompt is assembled in one fixed order.
import { anchoredPrompt } from './imageActions';
import { resolveFields, type AnchorRole, type Anchors, type Notes, type Ref } from './anchors';
import { assemblePrompt, type FieldKey, type Fields, type PromptRecord } from './promptRecord';

export interface BlankDef { key: FieldKey; label: string; hint: string; roles: AnchorRole[] }

/** The seven blanks, in the order they are assembled. `roles` are the anchor names that make sense to drop into that blank. */
export const BLANK_DEFS: BlankDef[] = [
  { key: 'subject', label: 'Who', hint: 'who is in the picture, e.g. {me} and {professor}, or describe someone', roles: ['me', 'professor', 'extra'] },
  { key: 'action', label: 'Doing what', hint: 'what they are doing, e.g. presenting at a whiteboard', roles: [] },
  { key: 'setting', label: 'Where', hint: 'the place, e.g. {place} or a bright college classroom', roles: ['place'] },
  { key: 'lighting', label: 'Light', hint: 'e.g. warm golden-hour light', roles: [] },
  { key: 'style', label: 'Look', hint: 'e.g. stained-glass mosaic art, cinematic film still', roles: [] },
  { key: 'camera', label: 'Camera', hint: 'e.g. medium shot, wide shot, close-up', roles: [] },
  { key: 'mood', label: 'Mood', hint: 'e.g. proud, cozy, mysterious', roles: [] },
];

export const blankKeys = (): FieldKey[] => BLANK_DEFS.map((b) => b.key);

/** Blanks -> one scene record. A picture with people in it defaults to a medium shot so they are visible. */
export function sceneRecordFromBlanks(blanks: Partial<Fields>, anchors: Anchors, on: boolean, seed: number, notes?: Notes): { record: PromptRecord; refs: Ref[]; missing: AnchorRole[] } {
  const { fields, refs, missing } = resolveFields(blanks, anchors, on, notes);
  const record: PromptRecord = {
    ...fields,
    style: fields.style || 'photorealistic',
    camera: fields.camera || (fields.subject || fields.action ? 'medium shot' : 'wide cinematic shot'),
    seed,
  };
  return { record, refs, missing };
}

export interface Dissection { prompt: string; refs: Ref[]; missing: AnchorRole[]; record: PromptRecord }

/** What will actually be sent: the prompt, which photo is which image, and which named photos are still missing. */
export function describeSend(blanks: Partial<Fields>, anchors: Anchors, on: boolean, notes?: Notes): Dissection {
  const { record, refs, missing } = sceneRecordFromBlanks(blanks, anchors, on, 0, notes);
  return { record, refs, missing, prompt: refs.length ? anchoredPrompt('scene', record, refs) : assemblePrompt('scene', record) };
}

export const isEmptyBlanks = (b: Partial<Fields>): boolean => blankKeys().every((k) => !(b[k] ?? '').trim());
