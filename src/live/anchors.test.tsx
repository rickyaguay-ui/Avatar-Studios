import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_NAMES, anyAnchor, applyNames, emptyAnchors, primaryPerson, refRule, resolveFields, rolesIn, type Anchors } from './anchors';
import { BLANK_DEFS, describeSend, isEmptyBlanks, sceneRecordFromBlanks } from './templates';
import { PERSONAL_STARTERS, findPersonal, personalNeeds } from './personal';
import { planSlide, generateSlideImage } from './slideActions';
import { DEFAULT_DECK, LIMITS, STARTER_DECKS, newSlide, slidesFromOutline } from './slides';
import type { ImageApi } from './imageActions';
import { BlanksForm } from './BlanksForm';
import { AnchorBar } from './AnchorPanel';
import { Shell } from '../App';
import { LIVE_STEPS } from './steps';
import { StudioProvider, makeInitial, makeReducer } from '../studio/state';

const URL = (n: string) => `data:image/jpeg;base64,${n}`;
const all: Anchors = { me: URL('ME'), professor: URL('PROF'), place: URL('PLACE'), extra: URL('EXTRA') };
const ok = (imageUrl: string, extra = {}) => ({ ok: true as const, data: { imageUrl, ...extra } });
const crop = async (u: string) => `cropped:${u}`;
const deck = { ...DEFAULT_DECK, seed: 9 };

/* ---------------- the template engine ---------------- */

test('blanks name anchor photos; the engine numbers the images in order of first appearance and says "image N"', () => {
  const r = resolveFields({ subject: '{me} and {professor}', setting: 'in front of {place}', style: 'mosaic' }, all, true);
  assert.deepEqual(r.refs.map((x) => x.role), ['me', 'professor', 'place']);
  assert.equal(r.fields.subject, 'the person in image 1 and the professor in image 2');
  assert.equal(r.fields.setting, 'in front of the place shown in image 3');
  assert.equal(r.fields.style, 'mosaic');
  assert.deepEqual(r.missing, []);
});

test('numbering follows the fixed blank order, not the order the keys were typed', () => {
  assert.deepEqual(rolesIn({ setting: '{place}', subject: '{me}' }), ['me', 'place']);
  const r = resolveFields({ setting: '{place}', subject: '{me}' }, all, true);
  assert.deepEqual(r.refs.map((x) => x.role), ['me', 'place']);
});

test('the same name twice is one reference image', () => {
  const r = resolveFields({ subject: '{me}', action: '{me} waving' }, all, true);
  assert.equal(r.refs.length, 1);
  assert.equal(r.fields.action, 'the person in image 1 waving');
});

test('without a photo (or with anchors switched off) a plain stand-in is used, nothing is sent, and the page is told what is missing', () => {
  const none = resolveFields({ subject: '{me} and {professor}', setting: '{place}', action: '{extra}' }, emptyAnchors(), true);
  assert.deepEqual(none.refs, []);
  assert.equal(none.fields.subject, 'a college student and a college professor');
  assert.equal(none.fields.setting, 'a college campus');
  assert.equal(none.fields.action, '');
  assert.deepEqual(none.missing, ['me', 'professor', 'extra', 'place'], 'in the order the names appear in the blanks');
  const off = resolveFields({ subject: '{professor}' }, all, false);
  assert.deepEqual(off.refs, []); assert.equal(off.fields.subject, 'a college professor');
  assert.equal(anyAnchor(emptyAnchors()), false); assert.equal(anyAnchor(all), true);
});

test('reference rules say what each image is; people keep their face, a place keeps its buildings', () => {
  const rule = refRule([{ role: 'professor', url: 'a' }, { role: 'me', url: 'b' }, { role: 'place', url: 'c' }]);
  assert.match(rule, /Image 1 shows the professor: keep exactly the same face, hair, glasses and beard as in this photo, so the new picture looks like them\./);
  assert.match(rule, /Image 2 shows the person: keep exactly the same face and hair as in this photo, so the new picture looks like them\./);
  assert.doesNotMatch(refRule([{ role: 'me', url: 'b' }]), /facial hair|beard|mustache|stubble|clean-shaven|glasses/i, 'never name features Ricky does not have');
  assert.match(refRule([{ role: 'professor', url: 'a' }]), /glasses and beard/, 'the professor keeps his glasses and beard');
  assert.doesNotMatch(rule, /facial hair/, 'no "keep the facial hair" for anyone');
  assert.match(rule, /Image 3 shows the real place: keep its buildings and look as the setting\./);
  assert.equal(refRule([]), '');
});

test('the first person photo is me, then the professor, then the extra; a place alone is not a person', () => {
  assert.equal(primaryPerson(all, true)!.role, 'me');
  assert.equal(primaryPerson({ ...all, me: null }, true)!.role, 'professor');
  assert.equal(primaryPerson({ ...emptyAnchors(), place: URL('P') }, true), null);
  assert.equal(primaryPerson(all, false), null);
});

test('narration names: {myName} and {profName} are swapped, blanks fall back to the defaults', () => {
  assert.equal(applyNames('This is {myName}. Thanks, {profName}.', { me: 'Ricky', professor: 'Professor Hanegan' }), 'This is Ricky. Thanks, Professor Hanegan.');
  assert.equal(applyNames('{myName} / {profName}', { me: ' ', professor: '' }), `${DEFAULT_NAMES.me} / ${DEFAULT_NAMES.professor}`);
});

test('blanks become ONE record and ONE prompt: reference rules first, then the fixed assembly order', () => {
  const { record, refs } = sceneRecordFromBlanks({ subject: '{professor}', action: 'teaching', setting: 'a classroom', lighting: 'warm light', style: 'mosaic', mood: 'inspiring' }, all, true, 5);
  assert.equal(record.seed, 5); assert.equal(record.camera, 'medium shot', 'a picture with a person defaults to a medium shot');
  assert.equal(refs.length, 1);
  const d = describeSend({ subject: '{professor}', action: 'teaching', setting: 'a classroom', lighting: 'warm light', style: 'mosaic', mood: 'inspiring' }, all, true);
  assert.match(d.prompt, /^Image 1 shows the professor/);
  assert.match(d.prompt, /mosaic, medium shot: a classroom, with the professor in image 1, teaching, warm light, inspiring mood\./);
  const plain = describeSend({ setting: 'a library' }, emptyAnchors(), false);
  assert.equal(plain.prompt, 'photorealistic, wide cinematic shot: a library. Empty foreground with open space in the center. No people, no text, no logos.');
  assert.equal(isEmptyBlanks({}), true); assert.equal(isEmptyBlanks({ mood: 'x' }), false);
  assert.deepEqual(BLANK_DEFS.map((b) => b.key), ['subject', 'action', 'setting', 'lighting', 'style', 'camera', 'mood']);
});

test('same blanks, same anchors, same seed: the same prompt every time', () => {
  const b = { subject: '{me} and {professor}', setting: '{place}', style: 'cinematic', camera: 'wide shot' };
  assert.equal(describeSend(b, all, true).prompt, describeSend({ ...b }, { ...all }, true).prompt);
});

/* ---------------- the personal starters ---------------- */

test('four personal starters, each its own narration, caption and look; the blanks are complete', () => {
  assert.equal(PERSONAL_STARTERS.length, 4);
  assert.equal(new Set(PERSONAL_STARTERS.map((p) => p.narration)).size, 4, 'different narration for each');
  assert.ok(new Set(PERSONAL_STARTERS.map((p) => p.fields.style)).size >= 3, 'the looks differ');
  for (const p of PERSONAL_STARTERS) {
    for (const def of BLANK_DEFS) assert.ok((p.fields[def.key] ?? '').trim(), `${p.id}.${def.key}`);
    assert.ok(p.caption.length <= LIMITS.caption && p.sentence.length <= 400 && p.blurb.length > 10, p.id);
    const longest = applyNames(p.narration, { me: 'm'.repeat(40), professor: 'p'.repeat(40) });
    assert.ok(longest.length <= LIMITS.narration, `${p.id} narration is ${longest.length} characters with the longest names`);
    assert.match(p.narration, /\./);
  }
});

test('the starters use the photos they should: professor, me, place (and the project one is about the project)', () => {
  assert.deepEqual(personalNeeds(findPersonal('me-professor')!), ['professor']);
  assert.deepEqual(personalNeeds(findPersonal('me-builder')!), ['me']);
  assert.deepEqual(personalNeeds(findPersonal('rose-state')!), ['me', 'professor', 'place']);
  assert.deepEqual(personalNeeds(findPersonal('finals-project')!), ['me']);
  assert.match(findPersonal('finals-project')!.narration, /AI\/ML 1003/);
  assert.match(findPersonal('rose-state')!.sentence, /Rose State/);
  for (const p of PERSONAL_STARTERS) assert.doesNotMatch(JSON.stringify(p), /Hanegan/, 'no real surname is baked into the site');
});

test('the Rose State starter makes ONE picture with three reference images, in a fixed order', () => {
  const p = findPersonal('rose-state')!;
  const d = describeSend(p.fields, all, true);
  assert.deepEqual(d.refs.map((r) => r.role), ['me', 'professor', 'place']);
  assert.match(d.prompt, /^Image 1 shows the person.* Image 2 shows the professor.* Image 3 shows the real place/);
  assert.match(d.prompt, /the person in image 1 and the professor in image 2/);
  assert.match(d.prompt, /in front of the place shown in image 3/);
  const bare = describeSend(p.fields, emptyAnchors(), true);
  assert.deepEqual(bare.missing, ['me', 'professor', 'place']);
  assert.match(bare.prompt, /a college student and a college professor/);
});

test('"My presentation" is a slideshow deck of the four starters, each slide already in blanks mode', () => {
  const sd = STARTER_DECKS.find((x) => x.id === 'my-presentation')!;
  assert.equal(sd.items.length, 4);
  const slides = slidesFromOutline(sd.items, deck);
  assert.equal(slides.length, 4);
  for (const sl of slides) assert.ok(sl.fields && sl.fields.subject, 'slides start with their blanks filled');
  assert.deepEqual(slides.map((x) => x.caption), PERSONAL_STARTERS.map((p) => p.caption));
  assert.equal(STARTER_DECKS[1].id, 'my-presentation', 'it is the second one in the list, after the final-presentation deck');
});

/* ---------------- slides use the same engine ---------------- */

test('planSlide: blanks mode resolves the named photos and uses the deck look only where Look is empty', () => {
  const p = findPersonal('me-professor')!;
  const withLook = planSlide(deck, { scene: p.sentence, seed: 3, fields: p.fields }, { anchors: all, on: true });
  assert.deepEqual(withLook.refs.map((r) => r.role), ['professor']);
  assert.match(withLook.prompt, /stained-glass mosaic art/);
  const noStyle = planSlide({ ...deck, style: 'watercolor painting' }, { scene: 'x', seed: 3, fields: { ...p.fields, style: '' } }, { anchors: all, on: true });
  assert.match(noStyle.prompt, /watercolor painting/);
  const plain = planSlide(deck, { scene: 'a library at night', seed: 1, fields: null }, { anchors: all, on: true });
  assert.deepEqual(plain.refs.map((r) => r.role), ['me'], 'a plain-words slide uses the first person photo');
  assert.match(plain.prompt, /^Image 1 shows the real person/);
  assert.deepEqual(planSlide({ ...deck, withPerson: false }, { scene: 'a library', seed: 1, fields: null }, { anchors: all, on: true }).refs, []);
  assert.deepEqual(planSlide(deck, { scene: 'a library', seed: 1, fields: null }, { anchors: all, on: false }).refs, []);
});

test('a slide from the starter deck is generated in ONE call with its reference photos; without photos it is plain text-to-image', async () => {
  const calls: { fn: string; req: any }[] = [];
  const api: ImageApi = {
    generateImage: async (req) => { calls.push({ fn: 'gen', req }); return ok('GEN', { width: 1024, height: 576 }); },
    editImage: async (req) => { calls.push({ fn: 'edit', req }); return ok('EDIT'); },
  };
  const slide = slidesFromOutline(STARTER_DECKS.find((x) => x.id === 'my-presentation')!.items, deck)[2]; // Rose State: me + professor + place
  const a = await generateSlideImage(api, deck, slide, { anchors: all, on: true }, crop);
  assert.ok(a.ok && a.anchored);
  assert.deepEqual(calls[0].req.images, [all.me, all.professor, all.place]);
  assert.equal(calls[0].req.width, 1024); assert.equal(calls[0].req.height, 576); assert.equal(calls[0].req.seed, slide.seed);
  const b = await generateSlideImage(api, deck, slide, { anchors: emptyAnchors(), on: true }, crop);
  assert.ok(b.ok && !b.anchored); assert.equal(calls[1].fn, 'gen'); assert.match(calls[1].req.prompt, /a college student and a college professor/);
  const none = await generateSlideImage(api, deck, newSlide({ scene: '' }), { anchors: all, on: true }, crop);
  assert.deepEqual(none, { ok: false, message: 'Describe the picture for this slide first.' });
});

/* ---------------- state and screens ---------------- */

test('state: photos are kept by role; adding one turns anchors on, removing the last turns them off; names update', () => {
  const r = makeReducer(true);
  let s = makeInitial(true);
  assert.equal(anyAnchor(s.anchors), false);
  s = r(s, { t: 'anchorOn', on: true }); assert.equal(s.anchorOn, false, 'cannot switch on with no photos');
  s = r(s, { t: 'anchor', role: 'professor', url: URL('P') }); assert.deepEqual([s.anchors.professor, s.anchorOn], [URL('P'), true]);
  s = r(s, { t: 'anchor', role: 'me', url: URL('M') });
  s = r(s, { t: 'anchorOn', on: false }); assert.equal(s.anchorOn, false);
  s = r(s, { t: 'anchor', role: 'me', url: null }); assert.equal(s.anchors.me, null); assert.equal(s.anchors.professor, URL('P'));
  s = r(s, { t: 'anchorOn', on: true });
  s = r(s, { t: 'anchor', role: 'professor', url: null }); assert.deepEqual([anyAnchor(s.anchors), s.anchorOn], [false, false]);
  s = r(s, { t: 'names', patch: { professor: 'Professor X' } }); assert.equal(s.names.professor, 'Professor X'); assert.equal(s.names.me, DEFAULT_NAMES.me);
  s = r(s, { t: 'sceneFields', fields: { mood: 'proud' } }); assert.deepEqual(s.sceneFields, { mood: 'proud' });
});

test('the anchor bar has four named slots, asks for permission only for people, and never claims to save anything', () => {
  const html = renderToStaticMarkup(createElement(StudioProvider, null, createElement(AnchorBar)));
  for (const role of ['me', 'professor', 'place', 'extra']) assert.match(html, new RegExp(`data-testid="anchor-input-${role}"`));
  assert.match(html, /never saved/); assert.match(html, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.doesNotMatch(html, /anchor-consent/, 'the permission tick only appears once a photo is chosen');
  assert.match(html, /Names used in the narration/);
  const withTwo = { ...makeInitial(true), anchors: { ...emptyAnchors(), me: URL('M'), place: URL('P') }, anchorOn: true };
  const html2 = renderToStaticMarkup(createElement(StudioProvider, { init: withTwo }, createElement(AnchorBar)));
  assert.match(html2, /alt="Me anchor photo"/); assert.match(html2, /alt="Place anchor photo"/);
  assert.match(html2, /data-testid="anchor-input-professor"/); assert.doesNotMatch(html2, /data-testid="anchor-input-me"/);
  assert.match(html2, /data-testid="anchor-on"[^>]*checked/);
});

test('the blanks form shows the seven blanks, the exact prompt, which photo is which image, and what is missing', () => {
  const init = { ...makeInitial(true), anchors: { ...emptyAnchors(), professor: URL('P') }, anchorOn: true };
  const html = renderToStaticMarkup(createElement(StudioProvider, { init }, createElement(BlanksForm, { value: { subject: '{professor} and {me}', setting: '{place}', style: 'mosaic' }, onChange: () => {}, idPrefix: 't' })));
  for (const label of ['Who', 'Doing what', 'Where', 'Light', 'Look', 'Camera', 'Mood']) assert.match(html, new RegExp(`>${label}<`));
  assert.match(html, /What will be sent: one generation/);
  assert.match(html, /Image 1 = Professor photo/);
  assert.match(html, /No photo yet for: Me, Place/);
  assert.match(html, /data-testid="t-add-subject-professor"/); assert.match(html, /data-testid="t-add-setting-place"/);
});

test('the anchor bar is on every Live screen', () => {
  for (const st of LIVE_STEPS) {
    const html = renderToStaticMarkup(createElement(StudioProvider, { init: { ...makeInitial(true), step: st.id, walkthrough: false } }, createElement(Shell)));
    assert.match(html, /data-testid="anchor-bar"/, `anchor bar on the ${st.id} screen`);
  }
});

/* ---------------- the final-presentation deck ---------------- */

import { FINAL_SLIDES, LOOK_LADDER } from './finalDeck';

test('final deck: nine slides that follow the talk in order: open, part one, part two, part three, close', () => {
  assert.equal(FINAL_SLIDES.length, 9);
  assert.deepEqual(FINAL_SLIDES.map((s) => s.part), ['open', 'one', 'one', 'one', 'two', 'two', 'two', 'three', 'close']);
  const d = STARTER_DECKS[0];
  assert.equal(d.id, 'final-presentation'); assert.equal(d.items.length, 9);
});

test('final deck: the professor goes from photorealistic to stained-glass avatar, one step per slide, never going back', () => {
  assert.equal(LOOK_LADDER.length, 9); assert.equal(new Set(LOOK_LADDER).size, 9);
  assert.match(LOOK_LADDER[0], /^photorealistic photograph/); assert.match(LOOK_LADDER[8], /^stained-glass mosaic art/);
  FINAL_SLIDES.forEach((s, i) => assert.equal(s.fields.style, LOOK_LADDER[i], `slide ${i + 1} look`));
  for (const s of FINAL_SLIDES) assert.ok(rolesIn(s.fields).includes('professor'), `${s.caption} has the professor`);
});

test('final deck: every slide has all seven blanks, its own caption and narration, and fits the slide limits with the longest names', () => {
  assert.equal(new Set(FINAL_SLIDES.map((s) => s.narration)).size, 9);
  assert.equal(new Set(FINAL_SLIDES.map((s) => s.caption)).size, 9);
  for (const s of FINAL_SLIDES) {
    for (const def of BLANK_DEFS) assert.ok((s.fields[def.key] ?? '').trim(), `${s.caption}.${def.key}`);
    assert.ok(s.caption.length <= LIMITS.caption && s.sentence.length <= LIMITS.scene, s.caption);
    assert.ok(applyNames(s.narration, { me: 'm'.repeat(40), professor: 'p'.repeat(40) }).length <= LIMITS.narration, `${s.caption} narration too long`);
  }
});

test('final deck: all four things the rubric asks for are covered by a slide', () => {
  const text = FINAL_SLIDES.map((s) => `${s.caption} ${s.narration}`).join(' ');
  for (const part of [/problem/i, /prototype/i, /demo/i, /scope/i, /functionality, mechanics, design and appearance/i, /learn/i, /future/i, /Questions/]) assert.match(text, part);
});

test('final deck: with both photos a slide is one generation with two references; with none it is a plain picture of stand-ins', async () => {
  const slide = slidesFromOutline(STARTER_DECKS[0].items, deck)[8];
  const calls: any[] = [];
  const api: ImageApi = {
    generateImage: async (req) => { calls.push(['gen', req]); return ok('G', { width: 1024, height: 576 }); },
    editImage: async (req) => { calls.push(['edit', req]); return ok('E'); },
  };
  await generateSlideImage(api, deck, slide, { anchors: all, on: true }, crop);
  assert.equal(calls[0][0], 'edit'); assert.deepEqual(calls[0][1].images, [all.professor, all.me]);
  assert.match(calls[0][1].prompt, /stained-glass mosaic art/);
  await generateSlideImage(api, deck, slide, { anchors: emptyAnchors(), on: true }, crop);
  assert.equal(calls[1][0], 'gen'); assert.match(calls[1][1].prompt, /a college professor and a college student/);
});
