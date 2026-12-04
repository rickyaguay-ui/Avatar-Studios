import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_DECK, MAX_SLIDES, STARTER_DECKS, addSlide, defaultDurationMs, hasAnyContent, moveSlide, newSlide, removeSlide, runSequential,
  slidePrompt, slideSeed, slideTimeMs, slidesFromOutline, templateOutline, updateSlide, LIMITS,
} from './slides';
import { ANCHOR_MAX_PX, fitWithin, validateAnchorFile } from './anchor';
import { anchoredPrompt, applyChange, generateFirst, regenerate, wantsAnchor, type ImageApi } from './imageActions';
import { refRule, type Ref } from './anchors';
import { assemblePrompt, emptyFields, recordForAnchoredPortrait, type PromptRecord } from './promptRecord';
import { DEFAULT_FORM } from './portraitOptions';
import { generateNarration, narrationChars } from './slideActions';
import { frameAt, pickVideoMime, timeline, wrapLines } from './slideVideo';
import { LIVE_STEPS } from './steps';
import { STEPS, StudioProvider } from '../studio/state';
import { SlideshowStep } from './SlideshowStep';
import { SlidePlayer } from './SlidePlayer';
import { GUIDE, WELCOME } from './guide';

const deck = { ...DEFAULT_DECK, seed: 100 };
const ok = (imageUrl: string, extra = {}) => ({ ok: true as const, data: { imageUrl, ...extra } });
const record = (over: Partial<PromptRecord> = {}): PromptRecord => ({ ...emptyFields(), setting: 'a classroom', style: 'photorealistic', seed: 5, ...over });
const crop = async (u: string) => `cropped:${u}`;
const ME: Ref = { role: 'me', url: 'data:image/jpeg;base64,ME' };
const PROF: Ref = { role: 'professor', url: 'data:image/jpeg;base64,PROF' };

/* ---------------- slides: model and pure logic ---------------- */

test('a new slide is clipped to the limits and gets a timing from its narration', () => {
  const s = newSlide({ caption: 'c'.repeat(200), narration: 'word '.repeat(100), scene: 's'.repeat(500) });
  assert.equal(s.caption.length, LIMITS.caption); assert.equal(s.narration.length, LIMITS.narration); assert.equal(s.scene.length, LIMITS.scene);
  assert.equal(s.image, null); assert.equal(s.audio, null); assert.equal(s.fields, null);
  assert.equal(defaultDurationMs(''), 4000);
  assert.equal(defaultDurationMs('one two three'), 3500);            // floor
  assert.equal(defaultDurationMs('w '.repeat(100)), 12000);          // ceiling
  assert.ok(new Set([newSlide().id, newSlide().id, newSlide().id]).size === 3, 'ids are unique');
});

test('add, move, remove and update keep slides in order and never exceed the maximum', () => {
  let list = [newSlide({ caption: 'a' }), newSlide({ caption: 'b' }), newSlide({ caption: 'c' })];
  assert.deepEqual(moveSlide(list, 0, 1).map((s) => s.caption), ['b', 'a', 'c']);
  assert.deepEqual(moveSlide(list, 0, -1).map((s) => s.caption), ['a', 'b', 'c'], 'moving the first slide up does nothing');
  assert.deepEqual(moveSlide(list, 2, 1).map((s) => s.caption), ['a', 'b', 'c'], 'moving the last slide down does nothing');
  assert.deepEqual(removeSlide(list, list[1].id).map((s) => s.caption), ['a', 'c']);
  assert.equal(updateSlide(list, list[2].id, { caption: 'z' })[2].caption, 'z');
  assert.equal(list[2].caption, 'c', 'the original list is not changed');
  for (let i = 0; i < 20; i++) list = addSlide(list);
  assert.equal(list.length, MAX_SLIDES);
});

test('each slide gets its own seed from the deck seed, the same every time', () => {
  assert.equal(slideSeed(deck, 0), 100);
  assert.notEqual(slideSeed(deck, 1), slideSeed(deck, 2));
  assert.equal(slideSeed(deck, 3), slideSeed({ ...deck }, 3));
  assert.ok(slideSeed({ ...deck, seed: 2147483000 }, 50) < 2147483647);
});

test('time on screen: the set time, or the narration plus a pause, whichever is longer; narration off ignores the clip', () => {
  assert.equal(slideTimeMs({ durationMs: 4000, audioMs: null }), 4000);
  assert.equal(slideTimeMs({ durationMs: 4000, audioMs: 6000 }), 6400);
  assert.equal(slideTimeMs({ durationMs: 4000, audioMs: 6000 }, false), 4000);
  assert.equal(slideTimeMs({ durationMs: 100, audioMs: null }), 2000, 'never below the minimum');
});

test('slide prompts: locked style first; with an anchor, image 1 is the person; board text keeps its "no text" rule off', () => {
  assert.equal(slidePrompt(deck, { scene: 'a library at night.' }, false), `${deck.style}, wide shot: a library at night. No text, no logos.`);
  const a = slidePrompt(deck, { scene: 'a student presenting' }, true);
  assert.match(a, /^Image 1 shows the real person/); assert.match(a, /keep exactly the same face/); assert.match(a, /with the person from image 1/);
  assert.doesNotMatch(a, /facial hair|beard|mustache|stubble|shaven|glasses/);
  const prof = slidePrompt(deck, { scene: 'a teacher at the board' }, { role: 'professor', note: 'gray beard' });
  assert.match(prof, /same face, hair, glasses and beard/); assert.match(prof, /Details: gray beard\./); assert.doesNotMatch(prof, /clean-shaven/);
  assert.match(slidePrompt(deck, { scene: 'a board that reads "HELLO"' }, false), /No logos\.$/);
});

test('starter decks and the fixed template outline are complete and within limits', () => {
  assert.equal(STARTER_DECKS.length, 4);
  assert.deepEqual(STARTER_DECKS.map((d) => d.id), ['final-presentation', 'my-presentation', 'finals-story', 'how-it-works']);
  for (const sd of STARTER_DECKS) {
    assert.ok(sd.items.length >= 4 && sd.items.length <= MAX_SLIDES, sd.id);
    for (const it of sd.items) {
      assert.ok(it.caption.length <= LIMITS.caption && it.narration.length <= LIMITS.narration && it.scene.length <= LIMITS.scene, `${sd.id}: ${it.caption}`);
      assert.ok(it.caption && it.narration && it.scene);
    }
  }
  for (const n of [3, 4, 6, 7, 10]) {
    const out = templateOutline('my AI class project', n);
    assert.equal(out.length, Math.min(n, 7));
    assert.match(out[0].narration, /my AI class project/);
    assert.equal(out[out.length - 1].caption, 'Thank you', 'always ends on the closing slide');
  }
  const slides = slidesFromOutline(STARTER_DECKS[2].items, deck);
  assert.equal(slides.length, STARTER_DECKS[2].items.length);
  assert.equal(slides[1].seed, slideSeed(deck, 1));
  assert.equal(hasAnyContent([]), false); assert.equal(hasAnyContent(slides), true);
});

test('runSequential does one job at a time, in order, and can be stopped', async () => {
  const order: string[] = []; let running = 0, peak = 0;
  const done = await runSequential(['a', 'b', 'c'], async (x) => { running++; peak = Math.max(peak, running); order.push(x); await new Promise((r) => setTimeout(r, 2)); running--; });
  assert.equal(done, 3); assert.equal(peak, 1); assert.deepEqual(order, ['a', 'b', 'c']);
  let n = 0;
  const stopped = await runSequential([1, 2, 3, 4], async () => { n++; }, () => n >= 2);
  assert.equal(stopped, 2);
});

/* ---------------- anchor photo files ---------------- */

test('anchor file checks and shrinking', () => {
  assert.match(validateAnchorFile({ type: 'image/heic', size: 5000 })!, /JPEG, PNG or WebP/);
  assert.match(validateAnchorFile({ type: 'image/png', size: 30 * 1024 * 1024 })!, /25 MB/);
  assert.match(validateAnchorFile({ type: 'image/png', size: 10 })!, /empty/);
  assert.equal(validateAnchorFile({ type: 'image/jpeg', size: 200_000 }), null);
  assert.deepEqual(fitWithin(4000, 3000), { width: ANCHOR_MAX_PX, height: 768 });
  assert.deepEqual(fitWithin(729, 777), { width: 729, height: 777 }, 'small photos are never scaled up');
  assert.deepEqual(fitWithin(800, 3200), { width: 256, height: ANCHOR_MAX_PX });
});

test('with an anchor photo, portraits ignore the age/skin/hair/build picks and say "image 1"', () => {
  const rec = recordForAnchoredPortrait({ ...DEFAULT_FORM, wardrobe: 'a blazer' }, '', 9);
  assert.equal(rec.subject, 'the person in image 1, wearing a blazer');
  assert.doesNotMatch(JSON.stringify(rec), /light brown skin|short dark hair|average build/);
  const p = anchoredPrompt('portrait', rec, [PROF]);
  assert.ok(p.startsWith(refRule([PROF]))); assert.doesNotMatch(p, /Synthetic person/); assert.match(p, /of the person in image 1/);
  assert.match(assemblePrompt('portrait', rec), /Synthetic person/, 'without the anchor option the old wording is unchanged');
});

test('anchored generation happens only when there are reference photos', () => {
  assert.equal(wantsAnchor([ME]), true);
  assert.equal(wantsAnchor([]), false);
  assert.equal(wantsAnchor(null), false);
  assert.equal(wantsAnchor(undefined), false);
});

function fakeApi() {
  const calls: { fn: 'gen' | 'edit'; req: any }[] = [];
  const api: ImageApi = {
    generateImage: async (req) => { calls.push({ fn: 'gen', req }); return ok('data:image/jpeg;base64,GEN', { width: 1024, height: 576, seedHonored: true }); },
    editImage: async (req) => { calls.push({ fn: 'edit', req }); return ok('data:image/jpeg;base64,EDIT', { model: 'flux-2-klein-4b' }); },
  };
  return { api, calls };
}

test('generateFirst and regenerate send the reference photos as image 1, image 2 through the edit route, with the same seed', async () => {
  const { api, calls } = fakeApi();
  const person = record({ subject: 'the person in image 1 and the professor in image 2', seed: 77 });
  const r = await generateFirst(api, 'scene', person, crop, [ME, PROF]);
  assert.ok(r.ok); assert.equal(calls[0].fn, 'edit');
  assert.deepEqual(calls[0].req.images, [ME.url, PROF.url]); assert.equal(calls[0].req.image, ME.url); assert.equal(calls[0].req.seed, 77);
  assert.match(calls[0].req.prompt, /^Image 1 shows the person: .* Image 2 shows the professor:/);
  assert.equal(r.ok && r.version.label, 'Original (from me + professor)');
  assert.deepEqual(r.ok && r.version.refs, [ME, PROF], 'the picture remembers which photos made it');
  await regenerate(api, 'scene', person, 'Edited fields', crop, [ME, PROF]);
  assert.equal(calls[1].fn, 'edit');
  // no references: the normal text-to-image route, unchanged
  await generateFirst(api, 'scene', record(), crop, []);
  await generateFirst(api, 'portrait', record(), crop, null);
  assert.deepEqual(calls.slice(2).map((c) => c.fn), ['gen', 'gen']);
});

test('if the anchored call fails the user is told so; no silent fallback that would lose the face', async () => {
  const api: ImageApi = { generateImage: async () => ok('x'), editImage: async () => ({ ok: false, code: 'error', message: 'busy' }) };
  const r = await generateFirst(api, 'portrait', record(), crop, [ME]);
  assert.deepEqual(r, { ok: false, message: 'Could not use your anchor photos: busy' });
});

test('applyChange: a normal edit still uses the current image; the same-seed fallback keeps the picture\'s own reference photos', async () => {
  const calls: string[] = [];
  const failEdit: ImageApi = {
    generateImage: async () => { calls.push('gen'); return ok('G', { width: 1024, height: 576 }); },
    editImage: async (req) => { calls.push(req.images ? 'anchored-edit' : 'edit'); return req.images ? ok('A') : { ok: false, code: 'error', message: 'down' }; },
  };
  const cur = { url: 'CURRENT', record: record({ subject: 'a student' }), refs: [ME] };
  const r = await applyChange(failEdit, 'scene', cur, cur.record, 'make it brighter', 'Refine', crop);
  assert.deepEqual(calls, ['edit', 'anchored-edit']);
  assert.ok(r.ok && r.version.refs?.length === 1);
  const plain = await applyChange(failEdit, 'scene', { url: 'C', record: record() }, record(), 'x', 'Refine', crop);
  assert.ok(plain.ok); assert.equal(calls[calls.length - 1], 'gen', 'a picture with no references falls back to plain text-to-image');
});

test('narration: an empty line is refused; otherwise the voice service is asked once with the chosen voice', async () => {
  const seen: any[] = [];
  const api = { speak: async (req: any) => { seen.push(req); return ok('data:audio/mpeg;base64,AAA') as any; } };
  assert.equal((await generateNarration(api, '   ', { format: 'tiktok', host: 'mesa' })).ok, false);
  assert.equal(seen.length, 0);
  const r = await generateNarration(api, ' Hello there. ', { format: 'tiktok', host: 'mesa', voiceId: 'abc' });
  assert.ok(r.ok); assert.deepEqual(seen[0], { format: 'tiktok', host: 'mesa', voiceId: 'abc', text: 'Hello there.' });
  assert.equal(narrationChars([{ narration: 'abc ' }, { narration: '' }, { narration: ' de' }]), 5);
});

/* ---------------- video helpers ---------------- */

test('video: MP4 preferred, WebM as the fallback, nothing if the browser records neither', () => {
  assert.deepEqual(pickVideoMime(() => true), { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' });
  assert.equal(pickVideoMime((m) => m.startsWith('video/webm'))!.ext, 'webm');
  assert.equal(pickVideoMime((m) => m === 'video/webm;codecs=vp8,opus')!.mime, 'video/webm;codecs=vp8,opus');
  assert.equal(pickVideoMime(() => false), null);
  assert.equal(pickVideoMime(() => { throw new Error('x'); }), null);
});

test('video timeline: which slide is showing, how far through it, and the fade-in', () => {
  const durations = [4000, 3000, 5000];
  const { starts, total } = timeline(durations);
  assert.deepEqual(starts, [0, 4000, 7000]); assert.equal(total, 12000);
  assert.deepEqual(frameAt(starts, durations, 0), { index: 0, progress: 0, alpha: 1, prevAlpha: 0 });
  const mid = frameAt(starts, durations, 4250);
  assert.equal(mid.index, 1); assert.equal(mid.alpha, 0.5); assert.equal(mid.prevAlpha, 0.5);
  assert.equal(frameAt(starts, durations, 11999).index, 2);
  assert.equal(frameAt(starts, durations, 99999).progress, 1);
});

test('caption wrapping breaks on spaces and never loses a word', () => {
  const measure = (s: string) => s.length * 10;
  assert.deepEqual(wrapLines(measure, 'It started with a deadline', 120), ['It started', 'with a', 'deadline']);
  assert.deepEqual(wrapLines(measure, 'Supercalifragilistic', 50), ['Supercalifragilistic']);
  assert.deepEqual(wrapLines(measure, '   ', 100), []);
});

/* ---------------- steps and screens ---------------- */

test('Live has a Slideshow step after Preview; Demo\'s step list is unchanged', () => {
  assert.deepEqual(LIVE_STEPS.map((x) => x.id), ['format', 'avatar', 'voice', 'preview', 'slideshow', 'export', 'integrations']);
  assert.deepEqual(STEPS.map((x) => x.id), ['format', 'avatar', 'voice', 'preview', 'export', 'integrations']);
  for (const st of LIVE_STEPS) assert.ok(GUIDE[st.id], `guide text for ${st.id}`);
  assert.match(GUIDE.slideshow.title, /^5\. Slideshow/); assert.match(GUIDE.export.title, /^6\./); assert.match(GUIDE.integrations.title, /^7\./);
  assert.match(WELCOME.can[0], /Seven steps/);
});

const render = (el: React.ReactElement) => renderToStaticMarkup(createElement(StudioProvider, null, el));

test('the Slideshow screen shows the starter decks, the outline writer, the look and an empty slide list (the anchor photos live in the bar above every screen)', () => {
  const html = render(createElement(SlideshowStep));
  assert.match(html, /Starter slideshows/); assert.match(html, /Final presentation \(9 slides\)/); assert.match(html, /My presentation/); assert.match(html, /Finals day story/); assert.match(html, /How Avatar Studios works/);
  assert.match(html, /Write the outline/); assert.match(html, /Look \(locked for every slide\)/);
  assert.match(html, /data-testid="slides-empty"/); assert.match(html, /Nothing to play yet/);
  assert.match(html, /Build PowerPoint \(\.pptx\)/); assert.match(html, /Generate at least one picture to export/);
  assert.doesNotMatch(html, /data-testid="anchor-input/, 'one anchor bar for the whole app, not one per screen');
  assert.match(html, /Add anchor photos \(the bar at the top of every screen\)/);
});

test('the player says so when nothing has a picture, and shows the caption band when one does', () => {
  assert.match(renderToStaticMarkup(createElement(SlidePlayer, { slides: [newSlide({ caption: 'x' })], narrationOn: true })), /Nothing to play yet/);
  const s = { ...newSlide({ caption: 'It started with a deadline' }), image: 'data:image/png;base64,AAA' };
  const html = renderToStaticMarkup(createElement(SlidePlayer, { slides: [s, s], narrationOn: true }));
  assert.match(html, /data-testid="player-caption"/); assert.match(html, /It started with a deadline/); assert.match(html, /Slide 1 of 2/); assert.match(html, />Play</);
});
