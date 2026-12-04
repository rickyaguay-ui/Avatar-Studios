import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHORTCUTS, moveItem, normalizeLayout } from './SideTray';

test('the tray has the agreed shortcuts: 7 steps, intro, 4 showcase videos, generate, clear anchors, fullscreen', () => {
  assert.equal(SHORTCUTS.filter((s) => s.group === 'Steps').length, 7);
  for (const id of ['intro', 'showcase-deadline', 'showcase-professor', 'showcase-campus', 'showcase-how-it-works', 'generate-scene', 'clear-anchors', 'fullscreen'])
    assert.ok(SHORTCUTS.some((s) => s.id === id), id);
});

test('a stored layout keeps its order and hidden items, drops unknown ids and appends new shortcuts', () => {
  const l = normalizeLayout({ order: ['fullscreen', 'gone', 'intro', 'intro'], hidden: ['intro', 'gone'] });
  assert.deepEqual(l.order.slice(0, 2), ['fullscreen', 'intro']);
  assert.equal(l.order.length, SHORTCUTS.length);
  assert.deepEqual(l.hidden, ['intro']);
  assert.deepEqual(normalizeLayout('junk').order, SHORTCUTS.map((s) => s.id));
});

test('moving an item reorders, and out-of-range moves change nothing', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 5), ['a', 'b', 'c']);
});
