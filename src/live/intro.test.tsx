import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { INTRO_SLIDES, LiveIntro } from './LiveIntro';

test('the intro has 9 slides and every image file exists', () => {
  assert.equal(INTRO_SLIDES.length, 9);
  for (const s of INTRO_SLIDES) assert.ok(existsSync(`public${s}`), s);
});

test('the intro opens full screen on slide 1 with Next and Skip', () => {
  const html = renderToStaticMarkup(createElement(LiveIntro, { onDone: () => {} }));
  assert.match(html, /data-testid="live-intro"/);
  assert.match(html, /\/intro\/slide-1\.jpg/);
  assert.match(html, />Next</);
  assert.match(html, />Skip</);
});
