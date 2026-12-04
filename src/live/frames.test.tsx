import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TiktokFrame, AndroidFrame, PwaFrame } from '../studio/Frames';
import { neutralExample, userExample } from './neutral';
import { getExample } from '../services/examples';
import type { Cue } from '../types';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
const live = (over = {}) => ({ narrator: null as string | null, square: null as string | null, showSquare: true, ...over });
const render = (id: 'tiktok' | 'android' | 'pwa', cue: Cue, l: ReturnType<typeof live>) => {
  const ex = neutralExample(getExample(id));
  const C = id === 'tiktok' ? TiktokFrame : id === 'android' ? AndroidFrame : PwaFrame;
  return renderToStaticMarkup(createElement(C, { ex, cue, avatarSvg: SVG, portrait: '', playing: false, showSafe: false, live: l }));
};
const EMPTY: Cue = { at: 0, voiceover: '', onScreen: '' };
const HELLO: Cue = { at: 0, voiceover: 'Hello there.', onScreen: 'Hello there.' };

test('before the user writes a script there is no caption and no "Your message" box in any format', () => {
  for (const id of ['tiktok', 'android', 'pwa'] as const) {
    const html = render(id, neutralExample(getExample(id)).cues[0], live());
    assert.doesNotMatch(html, /Your message/, id);
    assert.doesNotMatch(html, /data-testid="caption"/, id);
  }
  assert.deepEqual(neutralExample(getExample('tiktok')).cues, [EMPTY]);
});

test('before an avatar exists there is no small square at all (only the circle placeholder)', () => {
  for (const id of ['tiktok', 'android', 'pwa'] as const) {
    const html = render(id, EMPTY, live());
    assert.doesNotMatch(html, /aria-label="Small square"/, id);
    assert.match(html, /aria-label="No avatar yet"/, id);
  }
});

test('TikTok: the caption sits at the top under "Following / For You", not in the middle over the face', () => {
  const html = render('tiktok', HELLO, live({ narrator: 'me.jpg', square: 'me.jpg' }));
  assert.match(html, /data-testid="caption"/);
  assert.match(html, /class="absolute inset-x-3 top-8 /);
  assert.ok(html.indexOf('For You') < html.indexOf('data-testid="caption"'));
  assert.doesNotMatch(html, /top:\s*\d+(\.\d+)?%/); // the old mid-frame position style is gone in Live
});

test('Android shows the "Install app" chip in Live, and the caption is top-left under the avatar row', () => {
  const html = render('android', HELLO, live({ narrator: 'me.jpg', square: 'me.jpg' }));
  assert.match(html, />Install app</);
  assert.match(html, /items-start justify-start text-left/);
  assert.match(html, />Hello there\.</);
});

test('the install button is only on Android in Live: not on PWA, not on TikTok', () => {
  const l = live({ narrator: 'me.jpg', square: 'me.jpg' });
  assert.doesNotMatch(render('pwa', HELLO, l), /Install/);
  assert.doesNotMatch(render('tiktok', HELLO, l), /Install/);
  assert.doesNotMatch(render('pwa', EMPTY, live()), /Install/, 'also before anything is written');
  assert.match(render('android', EMPTY, live()), />Install app</, 'also before anything is written');
});

test('Demo frames are unchanged: Android has its "Install app" chip and PWA keeps its "Install the app" button', () => {
  const demo = (id: 'android' | 'pwa') => {
    const ex = getExample(id);
    const C = id === 'android' ? AndroidFrame : PwaFrame;
    return renderToStaticMarkup(createElement(C, { ex, cue: ex.cues[0], avatarSvg: SVG, portrait: '', playing: false, showSafe: false }));
  };
  assert.match(demo('android'), />Install app</);
  assert.match(demo('pwa'), />Install the app</);
});

test('a written script brings the caption back', () => {
  const ex = userExample(neutralExample(getExample('tiktok')), 'Welcome to my greenhouse.');
  assert.equal(ex.cues[0].onScreen, 'Welcome to my greenhouse.');
});
