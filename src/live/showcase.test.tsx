import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PERSON_KEEP, rolesIn, type Anchors } from './anchors';
import type { ImageApi } from './imageActions';
import { LIMITS } from './slides';
import {
  SHOWCASE, SHOWCASE_DECK, SHOWCASE_IDS, SHOWCASE_SLIDE_COUNT, runShowcase, showcasePrompts, showcaseReady, showcaseSlides, showcaseUses,
} from './showcase';
import { DEFAULT_NAMES, cleanNote, primaryPerson, refRule, resolveFields } from './anchors';
import { AnchorBar } from './AnchorPanel';
import { makeInitial, makeReducer, StudioProvider } from '../studio/state';
import { MyPresentation } from './MyPresentation';
import { SlidePlayer } from './SlidePlayer';
import { StarterPicker } from './StarterPicker';

const PROF = 'data:image/jpeg;base64,PROF';
const ME = 'data:image/jpeg;base64,ME';
const PLACE = 'data:image/jpeg;base64,PLACE';
const anchors = (over: Partial<Anchors> = {}): Anchors => ({ me: null, professor: null, place: null, extra: null, ...over });
const crop = async (u: string) => `cropped:${u}`;
const ok = (imageUrl: string) => ({ ok: true as const, data: { imageUrl } });

/** An image api that records every call and answers with a numbered picture. */
function fakeApi(fail: (n: number, prompt: string) => boolean = () => false) {
  const calls: { prompt: string; images: string[]; seed: number }[] = [];
  const api: ImageApi = {
    async generateImage() { return { ok: false as const, code: 'error', message: 'generateImage should not be used with anchors' }; },
    async editImage(req) {
      calls.push({ prompt: req.prompt, images: req.images ?? [req.image], seed: req.seed ?? 0 });
      return fail(calls.length, req.prompt) ? { ok: false as const, code: 'error', message: 'Your output has been flagged' } : ok(`data:image/jpeg;base64,PIC${calls.length}`);
    },
  };
  return { api, calls };
}

/* ---------------- the two decks ---------------- */

test('both decks have the same eight steps within the app limits, with fixed seeds', () => {
  const prof = showcaseSlides('professor', DEFAULT_NAMES);
  const me = showcaseSlides('me', DEFAULT_NAMES);
  assert.equal(prof.length, SHOWCASE_SLIDE_COUNT);
  assert.equal(me.length, SHOWCASE_SLIDE_COUNT);
  assert.equal(SHOWCASE_SLIDE_COUNT, 8);
  for (const sl of [...prof, ...me]) {
    assert.ok(sl.caption && sl.caption.length <= LIMITS.caption, sl.caption);
    assert.ok(sl.narration && sl.narration.length <= LIMITS.narration, sl.caption);
    assert.ok(sl.scene && sl.scene.length <= LIMITS.scene, sl.caption);
    assert.ok(sl.fields && sl.image === null);
  }
  assert.deepEqual(prof.map((s) => s.caption), me.map((s) => s.caption), 'the same steps in both decks');
  assert.deepEqual(prof.map((s) => s.seed), me.map((s) => s.seed), 'the same seeds in both decks');
  assert.equal(new Set(prof.map((s) => s.seed)).size, SHOWCASE_SLIDE_COUNT, 'every slide has its own seed');
  assert.equal(prof[0].seed, SHOWCASE_DECK.seed);
  assert.deepEqual(showcaseSlides('me', DEFAULT_NAMES).map((s) => s.fields), me.map((s) => s.fields), 'same input, same blanks');
});

test('the deck runs from the anchor to fantasy, and the first slide follows the twin concept at Rose State', () => {
  const caps = showcaseSlides('professor', DEFAULT_NAMES).map((s) => s.caption);
  assert.equal(caps[0], 'The anchor and its glowing twin');
  assert.equal(caps[caps.length - 1], 'Fantasy');
  const first = showcaseSlides('professor', DEFAULT_NAMES)[0].fields!;
  assert.match(first.subject!, /hologram of the same person/);
  assert.match(first.setting!, /\{place\}/);
  assert.match(first.action!, /coffee/);
});

test('each deck uses only its own person photo; only slide 1 also uses the Place photo', () => {
  for (const id of SHOWCASE_IDS) {
    const slides = showcaseSlides(id, DEFAULT_NAMES);
    const other = id === 'professor' ? '{me}' : '{professor}';
    slides.forEach((sl, i) => {
      const roles = rolesIn(sl.fields!);
      assert.ok(roles.includes(SHOWCASE[id].role), `${id} slide ${i + 1} uses its person`);
      assert.equal(roles.includes('place'), i === 0, `${id} slide ${i + 1}: Place only on slide 1`);
      assert.ok(!JSON.stringify(sl.fields).includes(other), `${id} slide ${i + 1} never names the other person`);
    });
    assert.deepEqual(showcaseUses(id), { required: [SHOWCASE[id].role], optional: ['place'] });
  }
});

test('the talking points use the names from the anchor bar', () => {
  const named = showcaseSlides('professor', { me: 'Ricky', professor: 'Dr. Lee' });
  assert.match(named[0].narration, /Dr\. Lee/);
  assert.match(showcaseSlides('me', { me: 'Ricky', professor: 'Dr. Lee' })[0].narration, /Ricky/);
  assert.match(showcaseSlides('professor', DEFAULT_NAMES)[0].narration, /my professor/);
});

/* ---------------- what is sent ---------------- */

test('slide prompts: the person is image 1, the Rose State photo is image 2 (slide 1 only), same prompt every time', () => {
  const a = anchors({ professor: PROF, place: PLACE });
  const slides = showcaseSlides('professor', DEFAULT_NAMES);
  const p = showcasePrompts(slides, a, true);
  assert.deepEqual(p[0].refs, ['professor', 'place']);
  assert.match(p[0].prompt, /Image 1 shows the professor: keep exactly the same face/);
  assert.match(p[0].prompt, /Image 2 shows the real place/);
  assert.match(p[0].prompt, /the professor in image 1 on the left, and a glowing translucent cyan hologram of the same person on the right/);
  assert.match(p[0].prompt, /in front of the place shown in image 2/);
  for (const q of p.slice(1)) { assert.deepEqual(q.refs, ['professor']); assert.doesNotMatch(q.prompt, /Image 2/); assert.match(q.prompt, /the professor in image 1/); }
  assert.deepEqual(showcasePrompts(slides, a, true), p, 'deterministic');
  assert.equal(p[0].blanks.length, 7);
  assert.deepEqual(p[0].blanks.map((b) => b.label), ['Who', 'Doing what', 'Where', 'Light', 'Look', 'Camera', 'Mood']);
});

test('without a Place photo slide 1 uses a plain campus; the "me" deck calls the person "the person"', () => {
  const p = showcasePrompts(showcaseSlides('me', DEFAULT_NAMES), anchors({ me: ME }), true);
  assert.deepEqual(p[0].refs, ['me']);
  assert.match(p[0].prompt, /in front of a college campus/);
  assert.match(p[0].prompt, /the person in image 1/);
  assert.doesNotMatch(p[0].prompt, /Image 2/);
});

test('readiness: the person photo must be added and anchors switched on', () => {
  assert.deepEqual(showcaseReady('professor', anchors(), true), { ok: false, message: 'Add the Professor photo in the Anchor photos bar at the top first.' });
  assert.deepEqual(showcaseReady('me', anchors({ professor: PROF }), true), { ok: false, message: 'Add the Me photo in the Anchor photos bar at the top first.' });
  assert.equal((showcaseReady('me', anchors({ me: ME }), false) as { ok: false; message: string }).message.includes('Use them in new generations'), true);
  assert.deepEqual(showcaseReady('me', anchors({ me: ME }), true), { ok: true, hasPlace: false });
  assert.deepEqual(showcaseReady('professor', anchors({ professor: PROF, place: PLACE }), true), { ok: true, hasPlace: true });
});

/* ---------------- one click makes the whole deck ---------------- */

const base = (id: 'professor' | 'me', a: Anchors) => ({
  id, slides: [] as ReturnType<typeof showcaseSlides>, anchors: a, on: true, names: DEFAULT_NAMES, crop, onlyMissing: true,
  onSlides: () => {}, onStep: () => {}, shouldStop: () => false,
});

test('one run makes all eight pictures, one generation each, sending only the anchor photos', async () => {
  const { api, calls } = fakeApi();
  const seen: number[] = [];
  const r = await runShowcase({ ...base('professor', anchors({ professor: PROF, place: PLACE })), api, onSlides: (s) => seen.push(s.filter((x) => x.image).length) });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.made, 8); assert.deepEqual(r.failed, []); assert.equal(r.stopped, false);
  assert.equal(calls.length, 8, 'one generation per picture');
  assert.deepEqual(calls[0].images, [PROF, PLACE]);
  for (const c of calls.slice(1)) assert.deepEqual(c.images, [PROF]);
  assert.deepEqual(r.slides.map((s) => s.image), [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `data:image/jpeg;base64,PIC${n}`));
  assert.deepEqual(calls.map((c) => c.seed), showcaseSlides('professor', DEFAULT_NAMES).map((s) => s.seed), 'fixed seeds');
  assert.equal(seen[seen.length - 1], 8);
});

test('both decks use the same templates: only the anchor photo changes', async () => {
  const a = fakeApi(); const b = fakeApi();
  await runShowcase({ ...base('professor', anchors({ professor: PROF })), api: a.api });
  await runShowcase({ ...base('me', anchors({ me: ME })), api: b.api });
  assert.deepEqual(b.calls.map((c) => c.images), Array(8).fill([ME]));
  assert.deepEqual(a.calls.map((c) => c.seed), b.calls.map((c) => c.seed));
  const asPerson = (calls: { prompt: string }[]) => calls.map((c) => c.prompt.split(PERSON_KEEP.professor).join(PERSON_KEEP.me).split('the professor').join('the person'));
  assert.deepEqual(asPerson(a.calls), b.calls.map((c) => c.prompt), 'identical prompts apart from who the person is');
});

test('a refused picture is tried again with a new seed and then succeeds', async () => {
  const { api, calls } = fakeApi((n) => n === 1 || n === 5);
  const r = await runShowcase({ ...base('me', anchors({ me: ME })), api });
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(r.made, 8); assert.deepEqual(r.failed, []);
  assert.equal(calls.length, 10, 'two refusals, two retries');
  const fixed = showcaseSlides('me', DEFAULT_NAMES).map((s) => s.seed);
  assert.equal(calls[0].seed, fixed[0], 'the fixed seed is tried first');
  assert.notEqual(calls[1].seed, fixed[0], 'the retry uses a new seed');
  assert.equal(r.slides[0].seed, calls[1].seed, 'and that seed is kept with the slide');
});

test('a picture that keeps failing is reported after three tries; the rest of the deck is still made, and pressing again retries only it', async () => {
  const first = fakeApi((_n, prompt) => prompt.includes('steampunk'));
  const r1 = await runShowcase({ ...base('me', anchors({ me: ME })), api: first.api });
  assert.ok(r1.ok); if (!r1.ok) return;
  assert.equal(r1.made, 7);
  assert.equal(first.calls.length, 7 + 3, 'three tries for the failing picture');
  assert.deepEqual(r1.failed.map((f) => f.caption), ['Inventor']);
  assert.match(r1.failed[0].message, /flagged/);
  assert.equal(r1.slides.filter((s) => s.image).length, 7);
  const second = fakeApi();
  const r2 = await runShowcase({ ...base('me', anchors({ me: ME })), slides: r1.slides, api: second.api });
  assert.ok(r2.ok); if (!r2.ok) return;
  assert.equal(second.calls.length, 1, 'only the missing picture is made again');
  assert.equal(r2.slides.filter((s) => s.image).length, 8);
});

test('"Make every picture new" redoes all eight with new seeds; the normal run keeps the fixed seeds', async () => {
  const fixed = fakeApi();
  const r1 = await runShowcase({ ...base('me', anchors({ me: ME })), api: fixed.api });
  assert.ok(r1.ok); if (!r1.ok) return;
  const again = fakeApi();
  const r2 = await runShowcase({ ...base('me', anchors({ me: ME })), slides: r1.slides, api: again.api, onlyMissing: false, fresh: true });
  assert.ok(r2.ok); if (!r2.ok) return;
  assert.equal(again.calls.length, 8, 'every picture is made again');
  assert.notDeepEqual(again.calls.map((c) => c.seed), fixed.calls.map((c) => c.seed), 'with new seeds');
  assert.deepEqual(r2.slides.map((s) => s.seed), again.calls.map((c) => c.seed), 'the new seeds are kept with the slides');
  const keep = fakeApi();
  await runShowcase({ ...base('me', anchors({ me: ME })), slides: r1.slides, api: keep.api, onlyMissing: false });
  assert.deepEqual(keep.calls.map((c) => c.seed), fixed.calls.map((c) => c.seed), 'without fresh the fixed seeds are used');
});

test('glasses and beard are named only in the professor photo rule; the me deck never names them; no forced smile', () => {
  const all = anchors({ me: ME, professor: PROF, place: PLACE });
  const me = JSON.stringify(showcasePrompts(showcaseSlides('me', DEFAULT_NAMES), all, true).map((p) => p.prompt));
  assert.doesNotMatch(me, /glasses|beard|mustache|stubble|shaven|facial hair|smil|grin/i);
  for (const p of showcasePrompts(showcaseSlides('professor', DEFAULT_NAMES), all, true)) {
    assert.match(p.prompt, /glasses and beard/, 'the professor keeps his glasses and beard');
    assert.doesNotMatch(p.prompt.split(PERSON_KEEP.professor).join(''), /glasses|beard|facial hair|smil|grin/i, 'only the professor rule names them');
  }
});

test('Stop ends the run after the current picture and keeps what was made', async () => {
  const { api, calls } = fakeApi();
  const r = await runShowcase({ ...base('professor', anchors({ professor: PROF })), api, shouldStop: () => calls.length >= 3 });
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(r.stopped, true); assert.equal(r.made, 3); assert.equal(calls.length, 3);
  assert.equal(r.slides.filter((s) => s.image).length, 3);
});

test('with no anchor photo nothing is sent', async () => {
  const { api, calls } = fakeApi();
  const r = await runShowcase({ ...base('professor', anchors({ me: ME })), api });
  assert.equal(r.ok, false); assert.equal(calls.length, 0);
});

test('a thrown error in one picture is reported, not fatal', async () => {
  let n = 0;
  const api: ImageApi = {
    async generateImage() { return { ok: false as const, code: 'error', message: 'no' }; },
    async editImage() { n++; if (n >= 2 && n <= 4) throw new Error('network down'); return ok(`data:image/jpeg;base64,P${n}`); },
  };
  const r = await runShowcase({ ...base('me', anchors({ me: ME })), api });
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(r.made, 7); assert.equal(r.failed[0].message, 'network down');
});

/* ---------------- the screen ---------------- */

const withPictures = (id: 'professor' | 'me', n: number) => showcaseSlides(id, DEFAULT_NAMES).map((s, i) => (i < n ? { ...s, image: `data:image/jpeg;base64,PIC${i}` } : s));

test('the state keeps both decks, the open card and a run in progress', () => {
  const reduce = makeReducer(true);
  let s = makeInitial(true);
  assert.deepEqual(s.showcase, { professor: [], me: [] }); assert.equal(s.showcaseSel, null); assert.equal(s.showcaseRun, null);
  s = reduce(s, { t: 'showcase', id: 'me', slides: withPictures('me', 2) });
  s = reduce(s, { t: 'showcaseSel', id: 'me' });
  s = reduce(s, { t: 'showcaseRun', run: { id: 'me', done: 1, total: 8, label: 'Astronaut' } });
  assert.equal(s.showcase.me.length, 8); assert.equal(s.showcase.professor.length, 0); assert.equal(s.showcaseSel, 'me'); assert.equal(s.showcaseRun?.done, 1);
});

test('My presentation: the Play slide deck place lists both decks and is disabled until a deck has pictures', () => {
  const empty = renderToStaticMarkup(createElement(StudioProvider, { init: makeInitial(true) }, createElement(MyPresentation)));
  assert.match(empty, /Play slide deck:/);
  assert.match(empty, /Professor \(0 of 8\)/); assert.match(empty, /Me \(0 of 8\)/);
  assert.equal((empty.match(/<button[^>]*disabled=""[^>]*>\s*<span data-testid="play-/g) ?? []).length, 2);
  const s = { ...makeInitial(true), showcase: { professor: withPictures('professor', 8), me: withPictures('me', 3) } };
  const html = renderToStaticMarkup(createElement(StudioProvider, { init: s }, createElement(MyPresentation)));
  assert.match(html, /Professor \(8 of 8\)/); assert.match(html, /Me \(3 of 8\)/);
  assert.equal((html.match(/<button[^>]*disabled=""[^>]*>\s*<span data-testid="play-/g) ?? []).length, 0);
});

test('My presentation: the open card has one Generate button, a Play button, the prompts, and says what is missing', () => {
  const noPhoto = { ...makeInitial(true), showcaseSel: 'professor' as const };
  const a = renderToStaticMarkup(createElement(StudioProvider, { init: noPhoto }, createElement(MyPresentation)));
  assert.match(a, /Generate from the anchor photo/); assert.match(a, /Play slide deck/);
  assert.match(a, /Add the Professor photo in the Anchor photos bar at the top first/);
  assert.match(a, /<button[^>]*disabled=""[^>]*>\s*<span data-testid="showcase-generate"/, 'cannot generate without the photo');
  assert.match(a, /The prompts: what each picture sends/); assert.match(a, /Who/); assert.match(a, /glowing translucent cyan hologram/);
  const ready = { ...makeInitial(true), showcaseSel: 'me' as const, anchors: anchors({ me: ME, place: PLACE }), anchorOn: true };
  const b = renderToStaticMarkup(createElement(StudioProvider, { init: ready }, createElement(MyPresentation)));
  assert.match(b, /Uses your Me photo and your Place photo/);
  assert.doesNotMatch(b, /<button[^>]*disabled=""[^>]*>\s*<span data-testid="showcase-generate"/);
  assert.match(b, /the person in image 1/); assert.match(b, /the place shown in image 2/);
  assert.equal((b.match(/data-testid="showcase-tile-/g) ?? []).length, 8);
});

test('the My presentation pick list offers both slideshows first, then the single-picture starters', () => {
  const html = renderToStaticMarkup(createElement(StudioProvider, { init: makeInitial(true) }, createElement(StarterPicker)));
  assert.match(html, /Slideshow: my professor, photo to fantasy/); assert.match(html, /Slideshow: me, photo to fantasy/);
  assert.ok(html.indexOf('Slideshow: my professor') < html.indexOf('My professor: mosaic classroom'));
  assert.match(html, /data-testid="my-presentation"/);
});

test('the player can start playing at once and draw extras over the picture', () => {
  const slides = withPictures('professor', 3);
  const idle = renderToStaticMarkup(createElement(SlidePlayer, { slides, narrationOn: false }));
  assert.match(idle, />Play</);
  const auto = renderToStaticMarkup(createElement(SlidePlayer, { slides, narrationOn: false, autoPlay: true, extra: (s, i) => createElement('i', { 'data-extra': `${i}:${s.caption}` }) }));
  assert.match(auto, />Pause</);
  assert.match(auto, /data-extra="0:The anchor and its glowing twin"/);
});

/* ---------------- describing the photo ---------------- */

test("a note about a photo is cleaned and added to that photo's reference rule", () => {
  assert.equal(cleanNote('  clean-shaven,   short {dark} hair. '), 'clean-shaven, short dark hair');
  assert.equal(cleanNote('x'.repeat(300)).length, 120);
  assert.equal(cleanNote(undefined), '');
  const refs = resolveFields({ subject: '{me}', setting: 'in front of {place}' }, anchors({ me: ME, place: PLACE }), true, { me: 'clean-shaven, short dark hair' }).refs;
  assert.deepEqual(refs.map((r) => [r.role, r.note]), [['me', 'clean-shaven, short dark hair'], ['place', undefined]]);
  assert.match(refRule(refs), /Image 1 shows the person: .*looks like them\. Details: clean-shaven, short dark hair\. Image 2 shows the real place/);
  assert.equal(refRule(resolveFields({ subject: '{me}' }, anchors({ me: ME }), true).refs).includes('Details'), false, 'no note, no Details');
  assert.deepEqual(primaryPerson(anchors({ me: ME }), true, { me: 'no beard' }), { role: 'me', url: ME, note: 'no beard' });
});

test('the deck prompts and the images sent carry the note for the right person only', async () => {
  const slides = showcaseSlides('me', DEFAULT_NAMES);
  const withNote = showcasePrompts(slides, anchors({ me: ME, place: PLACE }), true, { me: 'clean-shaven', professor: 'grey beard' });
  for (const p of withNote) { assert.match(p.prompt, /Details: clean-shaven\./); assert.doesNotMatch(p.prompt, /grey beard/); }
  assert.doesNotMatch(showcasePrompts(slides, anchors({ me: ME }), true)[1].prompt, /Details/);
  const { api, calls } = fakeApi();
  const r = await runShowcase({ ...base('me', anchors({ me: ME })), api, notes: { me: 'clean-shaven, short dark hair' } });
  assert.ok(r.ok);
  assert.equal(calls.length, 8);
  for (const c of calls) assert.match(c.prompt, /Details: clean-shaven, short dark hair\./);
});

test('the state stores a note per photo, capped at 120 characters', () => {
  const reduce = makeReducer(true);
  const s = reduce(reduce(makeInitial(true), { t: 'anchorNote', role: 'me', text: 'clean-shaven' }), { t: 'anchorNote', role: 'professor', text: 'x'.repeat(200) });
  assert.equal(s.anchorNotes.me, 'clean-shaven'); assert.equal(s.anchorNotes.professor?.length, 120);
});

test('the note box shows in the deck card and in the anchor bar', () => {
  const init = { ...makeInitial(true), showcaseSel: 'me' as const, anchorNotes: { me: 'clean-shaven' } };
  const card = renderToStaticMarkup(createElement(StudioProvider, { init }, createElement(MyPresentation)));
  assert.match(card, /data-testid="showcase-note-input"/); assert.match(card, /value="clean-shaven"/);
  const bar = renderToStaticMarkup(createElement(StudioProvider, { init }, createElement(AnchorBar)));
  assert.match(bar, /data-testid="note-me"/); assert.match(bar, /data-testid="note-professor"/); assert.match(bar, /data-testid="note-place"/);
});

test('the prompts panel shows the reference rule, including what you said about your photo', () => {
  const init = { ...makeInitial(true), showcaseSel: 'me' as const, anchors: anchors({ me: ME, place: PLACE }), anchorOn: true, anchorNotes: { me: 'clean-shaven, short dark hair' } };
  const html = renderToStaticMarkup(createElement(StudioProvider, { init }, createElement(MyPresentation)));
  assert.match(html, /data-testid="showcase-rule"/);
  assert.match(html, /Image 1 shows the person: keep exactly the same face[^<]*Details: clean-shaven, short dark hair\./);
  assert.match(html, /Image 2 shows the real place/);
});
