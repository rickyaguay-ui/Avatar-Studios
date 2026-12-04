import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SHOWCASE_VIDEOS, ShowcasePlayer } from './ShowcaseVideos';

test('all four showcase videos and their posters are in the repo', () => {
  assert.deepEqual(SHOWCASE_VIDEOS.map((v) => v.title), ['The Deadline', 'AI Professor Showcase', 'Rose State Campus', 'How It Works']);
  for (const v of SHOWCASE_VIDEOS) {
    assert.ok(existsSync(`src/live/showcase-videos/${v.file}.mp4`), v.file);
    assert.ok(existsSync(`src/live/showcase-videos/${v.file}.jpg`), v.file);
  }
});

test('the player opens on the first video with a button for each of the four', () => {
  const html = renderToStaticMarkup(createElement(ShowcasePlayer, { onClose: () => {} }));
  assert.match(html, /data-testid="showcase"/);
  assert.match(html, /src="\/showcase\/01_The_Deadline_AI_ML_1003_Room_211\.mp4"/);
  for (const v of SHOWCASE_VIDEOS) assert.match(html, new RegExp(`data-testid="showcase-${v.id}"`));
  assert.match(html, /controls/);
});

test('only The Deadline narrates by default; the other three open muted with a Sound on button', () => {
  assert.deepEqual(SHOWCASE_VIDEOS.filter((v) => !v.startMuted).map((v) => v.id), ['deadline']);
  const first = renderToStaticMarkup(createElement(ShowcasePlayer, { onClose: () => {}, start: 0 }));
  assert.match(first, /data-testid="showcase-sound"[^>]*>Sound off</);
  assert.doesNotMatch(first, /<video[^>]*muted=""/);
  for (const start of [1, 2, 3]) {
    const html = renderToStaticMarkup(createElement(ShowcasePlayer, { onClose: () => {}, start }));
    assert.match(html, /data-testid="showcase-sound"[^>]*>Sound on</, String(start));
    assert.match(html, /<video[^>]*muted=""/, String(start));
  }
});

test('the showcase videos stay out of public/, so the Demo build never gets them', () => {
  for (const v of SHOWCASE_VIDEOS) assert.ok(!existsSync(`public/showcase/${v.file}.mp4`));
  assert.match(readFileSync('vite.config.ts', 'utf8'), /demo \? \[\] : \[liveSocialCard\(\), liveShowcaseVideos\(\)\]/);
});

test('the Preloaded menu lists the intro, all four showcase videos and the storyboard', async () => {
  const { PRELOADED } = await import('./PreloadedMenu');
  const labels = PRELOADED.flatMap((g) => g.items.map((i) => i.label));
  assert.deepEqual(labels, ['Full intro', 'The Deadline', 'AI Professor Showcase', 'Rose State Campus', 'How It Works', 'The Deadline storyboard']);
});
