import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import JSZip from 'jszip';
import { addTransition, buildImageZip, buildPptx, PPTX_MIME, transitionXml, type ExportSlide } from './pptx';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const SLIDES: ExportSlide[] = [
  { image: PNG, caption: 'It started with a deadline', narration: 'Finals week.', durationMs: 4200 },
  { image: JPG, caption: '', narration: '', durationMs: 3000 },
];

test('transition XML is a fade with the auto-advance time', () => {
  assert.equal(transitionXml(4200), '<p:transition spd="med" advClick="1" advTm="4200"><p:fade/></p:transition>');
});

test('the transition goes after clrMapOvr and before timing / extLst / the closing tag', () => {
  const base = '<p:sld><p:cSld><p:spTree/></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
  assert.equal(addTransition(`${base}</p:sld>`, 1000), `${base}${transitionXml(1000)}</p:sld>`);
  assert.equal(addTransition(`${base}<p:timing/></p:sld>`, 1000), `${base}${transitionXml(1000)}<p:timing/></p:sld>`);
  assert.equal(addTransition(`${base}<p:extLst/></p:sld>`, 1000), `${base}${transitionXml(1000)}<p:extLst/></p:sld>`);
  // an extLst inside cSld must not be mistaken for the slide-level one
  const inner = '<p:sld><p:cSld><p:spTree/><p:extLst/></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  assert.match(addTransition(inner, 500), /<\/p:clrMapOvr><p:transition [^>]*><p:fade\/><\/p:transition><\/p:sld>$/);
  // never twice
  const once = addTransition(`${base}</p:sld>`, 1000);
  assert.equal(addTransition(once, 2000), once);
});

test('buildPptx writes a real package: one picture per slide, notes, a fade and the auto-advance time on every slide', async () => {
  const blob = await buildPptx(SLIDES, 'My deck');
  assert.equal(blob.type, PPTX_MIME);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  mkdirSync('scripts/out', { recursive: true });
  writeFileSync('scripts/out/sample-deck.pptx', bytes); // kept for manual inspection (scripts/out is not committed)
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);
  assert.ok(names.includes('[Content_Types].xml'));
  assert.equal(names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length, 2);
  assert.ok(names.filter((n) => /^ppt\/media\//.test(n)).length >= 2, 'both pictures are in the package');
  const s1 = await zip.file('ppt/slides/slide1.xml')!.async('string');
  const s2 = await zip.file('ppt/slides/slide2.xml')!.async('string');
  assert.match(s1, /<p:transition spd="med" advClick="1" advTm="4200"><p:fade\/><\/p:transition>/);
  assert.match(s2, /advTm="3000"/);
  assert.ok(s1.indexOf('</p:clrMapOvr>') < s1.indexOf('<p:transition'), 'schema order: clrMapOvr then transition');
  assert.match(s1, /It started with a deadline/);
  assert.doesNotMatch(s2, /<a:t>/, 'a slide with no caption has no text box');
  assert.ok(names.some((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n)), 'speaker notes are written');
  assert.match(await zip.file('docProps/core.xml')!.async('string'), /My deck/);
});

test('buildImageZip holds the pictures with sequential names and a captions file', async () => {
  const zip = await JSZip.loadAsync(new Uint8Array(await (await buildImageZip(SLIDES)).arrayBuffer()));
  assert.deepEqual(Object.keys(zip.files).sort(), ['captions.txt', 'slide-01.png', 'slide-02.jpg']);
  assert.match(await zip.file('captions.txt')!.async('string'), /Slide 01: It started with a deadline\n {2}Narration: Finals week\./);
});
