// Named anchor photos and the template engine around them. One generation = people + place + doing + look, so the anchors are
// reference images for ONE call to the image model (FLUX.2 klein takes up to 4: "image 1", "image 2", ...). A template names the
// anchors it needs with {me}, {professor}, {place}, {extra} inside its blanks. The engine swaps each name for "the person in
// image 1" (and so on) in a fixed order, or for a plain fallback when that photo has not been added. Same input, same prompt.
// An optional note per photo ("clean-shaven, short dark hair") is added to that photo's reference rule.
import { FIELD_ORDER, emptyFields, type Fields } from './promptRecord';

export type AnchorRole = 'me' | 'professor' | 'place' | 'extra';
export type Anchors = Record<AnchorRole, string | null>;
export interface Ref { role: AnchorRole; url: string; note?: string }
/** What you say about a photo ("clean-shaven, short dark hair"), by role. It is added to that photo's reference rule. */
export type Notes = Partial<Record<AnchorRole, string>>;
export const cleanNote = (s: string | undefined): string => (s ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '').slice(0, 120);
const withNote = (role: AnchorRole, url: string, notes?: Notes): Ref => { const note = cleanNote(notes?.[role]); return note ? { role, url, note } : { role, url }; };

export const ANCHOR_ROLES: { id: AnchorRole; label: string; add: string }[] = [
  { id: 'me', label: 'Me', add: 'Add my photo' },
  { id: 'professor', label: 'Professor', add: "Add my professor's photo" },
  { id: 'place', label: 'Place', add: 'Add a place photo (Rose State)' },
  { id: 'extra', label: 'Extra', add: 'Add another photo' },
];
export const emptyAnchors = (): Anchors => ({ me: null, professor: null, place: null, extra: null });
export const anyAnchor = (a: Anchors): boolean => ANCHOR_ROLES.some((r) => !!a[r.id]);

/** How a role reads inside the prompt once it has a photo (image numbers are 1-based) and when it does not. */
const PHRASE: Record<AnchorRole, (n: number) => string> = {
  me: (n) => `the person in image ${n}`,
  professor: (n) => `the professor in image ${n}`,
  place: (n) => `the place shown in image ${n}`,
  extra: (n) => `the subject of image ${n}`,
};
const FALLBACK: Record<AnchorRole, string> = { me: 'a college student', professor: 'a college professor', place: 'a college campus', extra: '' };

const TOKEN = /\{(me|professor|place|extra)\}/g;
export const hasTokens = (s: string): boolean => /\{(me|professor|place|extra)\}/.test(s);

const tidy = (s: string) => s.replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '').trim();

/** Roles named in the blanks, in the order they first appear (fixed field order, then left to right). */
export function rolesIn(fields: Partial<Fields>): AnchorRole[] {
  const seen: AnchorRole[] = [];
  for (const k of FIELD_ORDER) {
    for (const m of (fields[k] ?? '').matchAll(TOKEN)) if (!seen.includes(m[1] as AnchorRole)) seen.push(m[1] as AnchorRole);
  }
  return seen;
}

export interface Resolved { fields: Fields; refs: Ref[]; missing: AnchorRole[] }

/** Swaps {role} names for "the student in image 1" etc. Reference images are numbered in order of first appearance. */
export function resolveFields(input: Partial<Fields>, anchors: Anchors, on: boolean, notes?: Notes): Resolved {
  const refs: Ref[] = [];
  const missing: AnchorRole[] = [];
  const number: Partial<Record<AnchorRole, number>> = {};
  const out = emptyFields();
  for (const k of FIELD_ORDER) {
    out[k] = tidy((input[k] ?? '').replace(TOKEN, (_all, r: AnchorRole) => {
      const url = on ? anchors[r] : null;
      if (!url) { if (!missing.includes(r)) missing.push(r); return FALLBACK[r]; }
      if (number[r] === undefined) { refs.push(withNote(r, url, notes)); number[r] = refs.length; }
      return PHRASE[r](number[r]!);
    }));
  }
  return { fields: out, refs, missing };
}

/** What each person photo must keep. Only name features the person really has: naming one they lack (even as "no beard")
 *  makes the model add it. Me: face and hair only. Professor: his glasses and beard are part of the likeness.
 *  Each is followed by ", so the new picture looks like them." */
export const PERSON_KEEP: Record<'me' | 'professor' | 'extra', string> = {
  me: 'keep exactly the same face and hair as in this photo',
  professor: 'keep exactly the same face, hair, glasses and beard as in this photo',
  extra: 'keep exactly the same face and hair as in this photo',
};

/** The sentences that tell the model what each reference image is. Empty when there are no references. */
export function refRule(refs: Ref[]): string {
  return refs.map((r, i) => {
    const n = i + 1;
    const note = r.note ? ` Details: ${cleanNote(r.note)}.` : ''; // what the user said about this photo, e.g. "clean-shaven"
    if (r.role === 'place') return `Image ${n} shows the real place: keep its buildings and look as the setting.${note}`;
    if (r.role === 'extra') return `Image ${n} is an extra reference: keep exactly what it shows.${note}`;
    return `Image ${n} shows ${r.role === 'professor' ? 'the professor' : 'the person'}: ${PERSON_KEEP[r.role]}, so the new picture looks like them.${note}`;
  }).join(' ');
}

/** The first person photo, used where a single person is wanted (the portrait builder, plain-text slides). */
export function primaryPerson(anchors: Anchors, on: boolean, notes?: Notes): Ref | null {
  if (!on) return null;
  for (const role of ['me', 'professor', 'extra'] as const) if (anchors[role]) return withNote(role, anchors[role]!, notes);
  return null;
}

/** Names for the spoken lines: "{myName}" and "{profName}" are swapped when a starter's narration is loaded. */
export interface Names { me: string; professor: string }
export const DEFAULT_NAMES: Names = { me: 'Ricky', professor: 'my professor' };
export function applyNames(text: string, names: Names): string {
  return text.replace(/\{myName\}/g, names.me.trim() || DEFAULT_NAMES.me).replace(/\{profName\}/g, names.professor.trim() || DEFAULT_NAMES.professor);
}
