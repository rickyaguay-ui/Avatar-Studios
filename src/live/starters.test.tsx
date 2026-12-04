import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STARTER_PACKS, startersFor, findStarter } from './starters';
import { StarterPicker } from './StarterPicker';
import { StudioProvider, makeReducer, makeInitial } from '../studio/state';
import { neutralExample } from './neutral';
import { getExample } from '../services/examples';

const FORMATS = ['tiktok', 'pwa', 'android'] as const;
const all = STARTER_PACKS.flatMap((p) => FORMATS.flatMap((f) => p.byFormat[f]));

test('two packs, each with at least two ideas for every format', () => {
  assert.equal(STARTER_PACKS.length, 2);
  for (const p of STARTER_PACKS) for (const f of FORMATS) assert.ok(p.byFormat[f].length >= 2, `${p.id}/${f}`);
});

test('every script fits the 500-character box, every scene the 400-character box, ids are unique', () => {
  for (const s of all) {
    assert.ok(s.script.length > 0 && s.script.length <= 500, s.id);
    assert.ok(s.scene.length > 0 && s.scene.length <= 400, s.id);
  }
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
});

test('every idea ties to the class and the two packs read differently', () => {
  for (const p of STARTER_PACKS) assert.ok(p.byFormat.tiktok.some((s) => /AI\/ML 1003/.test(s.script)), p.id);
  assert.notEqual(startersFor('student', 'tiktok')[0].script, startersFor('ai', 'tiktok')[0].script);
  assert.ok(findStarter('student-pwa-story'));
});

test('each format has its own angle: no script text is reused across formats', () => {
  assert.equal(new Set(all.map((s) => s.script)).size, all.length);
});

test('picking fills the script and the scene description in the store', () => {
  const r = makeReducer(true);
  const st = findStarter('ai-tiktok-prompt')!;
  let s = r(makeInitial(true), { t: 'script', text: st.script });
  s = r(s, { t: 'sceneDraft', text: st.scene });
  assert.equal(s.script, st.script);
  assert.equal(s.sceneDraft, st.scene);
});

test('the Format step lists both packs for the current format', () => {
  const html = renderToStaticMarkup(createElement(StudioProvider, null, createElement(StarterPicker)));
  assert.match(html, /Student life/);
  assert.match(html, /The AI behind the app/);
  assert.match(html, /Finals week POV/);
  assert.match(html, /Prompt to portrait/);
});

import { STARTER_FIELDS } from './starterFields';
import { assemblePrompt, emptyFields } from './promptRecord';

test('every starter has structured fields, so the prompt boxes are filled correctly', () => {
  for (const s of all) {
    const f = STARTER_FIELDS[s.id];
    assert.ok(f, s.id);
    for (const k of ['setting', 'lighting', 'style', 'camera', 'mood'] as const) assert.ok(f[k], `${s.id}.${k}`);
  }
});

test('Finals day fills subject, action, style and keeps the board text in the prompt', () => {
  const f = STARTER_FIELDS['student-tiktok-finalsday'];
  assert.match(f.subject!, /instructor/); assert.match(f.action!, /FINALS PRESENTATION TODAY/); assert.match(f.style!, /stained-glass/);
  const prompt = assemblePrompt('scene', { ...emptyFields(), ...f, seed: 1 });
  assert.match(prompt, /FINALS PRESENTATION TODAY/);
  assert.doesNotMatch(prompt, /No text/);
  assert.match(prompt, /^stained-glass mosaic art/);
});

test('picking stores the fields; editing the scene text clears them', () => {
  const r = makeReducer(true);
  const st = findStarter('student-tiktok-finalsday')!;
  let s = r(makeInitial(true), { t: 'sceneDraft', text: st.scene, fields: STARTER_FIELDS[st.id] });
  assert.equal(s.sceneFields?.subject, STARTER_FIELDS[st.id].subject);
  s = r(s, { t: 'sceneDraft', text: st.scene + ' more' });
  assert.equal(s.sceneFields, null);
});

test('scenes with no board text keep the usual no-text rule', () => {
  const prompt = assemblePrompt('scene', { ...emptyFields(), ...STARTER_FIELDS['ai-android-how'], seed: 1 });
  assert.match(prompt, /No people, no text, no logos/);
});

import { userExample } from './neutral';

test('no starter script is cut into stray fragments like "m.?" (a.m. stays inside its sentence)', () => {
  for (const s of all) {
    const ex = userExample(neutralExample(getExample('tiktok')), s.script);
    for (const c of ex.cues) assert.ok(c.voiceover.length > 4 && !/^[a-z]\.?\W*$/i.test(c.voiceover), `${s.id}: "${c.voiceover}"`);
  }
  const ex = userExample(neutralExample(getExample('tiktok')), 'Study group at 2 a.m.? Meet my AI avatar.');
  assert.deepEqual(ex.cues.map((c) => c.voiceover), ['Study group at 2 a.m.?', 'Meet my AI avatar.']);
});
