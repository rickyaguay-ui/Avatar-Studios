import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { INTRO_SLIDES, LiveIntro, StoryboardIntro } from './LiveIntro';
import { INTRO_SEQUENCE } from './introSequence';

test('the intro has 9 slides and every image file exists', () => {
  assert.equal(INTRO_SLIDES.length, 9);
  for (const s of INTRO_SLIDES) assert.ok(existsSync(`public${s}`), s);
});

test('the storyboard still opens on slide 1 with Next and Skip', () => {
  const html = renderToStaticMarkup(createElement(StoryboardIntro, { onDone: () => {} }));
  assert.match(html, /data-testid="storyboard-intro"/);
  assert.match(html, /\/intro\/slide-1\.jpg/);
  assert.match(html, />Next</);
  assert.match(html, />Skip</);
});

test('the intro is the five welcome clips, then The Deadline, and every file exists', () => {
  assert.deepEqual(INTRO_SEQUENCE.map((c) => c.title), ['Welcome', 'The Problem', 'The Work', 'Breakthrough', 'The Reveal', 'The Deadline']);
  for (const c of INTRO_SEQUENCE.slice(0, 5)) {
    assert.ok(existsSync(`src/live/intro-videos/${c.id}.mp4`), c.id);
    assert.ok(existsSync(`src/live/intro-videos/${c.id}.jpg`), c.id);
  }
  assert.ok(existsSync('src/live/showcase-videos/01_The_Deadline_AI_ML_1003_Room_211.mp4'));
  for (const c of INTRO_SEQUENCE) assert.ok(!existsSync(`public${c.src}`), `kept out of public/: ${c.src}`);
});

test('the intro opens on clip 1 with its caption, Next and Skip', () => {
  const html = renderToStaticMarkup(createElement(LiveIntro, { onDone: () => {} }));
  assert.match(html, /data-testid="live-intro"/);
  assert.match(html, /src="\/intro-video\/intro-1\.mp4"/);
  assert.match(html, /Hello AI class and welcome to Avatar Studios/);
  assert.match(html, />Next</);
  assert.match(html, />Skip</);
});
