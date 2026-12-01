// Route tests for generation and editing with Cloudflare mocked: no network, no cost.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

process.env.VERCEL = '1';
const { default: app } = await import('../../server');

let server: Server;
let base = '';
before(() => new Promise<void>((resolve) => {
  server = app.listen(0, () => { base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; resolve(); });
}));
after(() => new Promise<void>((resolve) => { server.close(() => resolve()); }));

type Call = { url: string; form?: Record<string, FormDataEntryValue>; json?: Record<string, unknown> };
const realFetch = globalThis.fetch;
function mockCloudflare(handler: (c: Call) => { ok: boolean; status?: number; body: unknown }) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (!url.includes('api.cloudflare.com')) return realFetch(input, init);
    const call: Call = { url };
    if (init?.body instanceof FormData) call.form = Object.fromEntries(init.body.entries());
    else if (typeof init?.body === 'string') call.json = JSON.parse(init.body);
    calls.push(call);
    const r = handler(call);
    return new Response(JSON.stringify(r.body), { status: r.status ?? (r.ok ? 200 : 400), headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = realFetch; } };
}
const withCf = () => { process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'; process.env.CLOUDFLARE_API_TOKEN = 'tok'; delete process.env.APP_ACCESS_CODE; };
const JPEG = '/9j/AAAA';
const IMG = `data:image/jpeg;base64,${JPEG}`;
const postTo = (path: string, body: unknown) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('generate-backdrop uses FLUX.2 klein with the exact size and the seed', async () => {
  withCf();
  const m = mockCloudflare(() => ({ ok: true, body: { result: { image: JPEG } } }));
  const r = await postTo('/api/generate-backdrop', { prompt: 'a library', seed: 42, width: 1024, height: 576 });
  m.restore();
  const j = await r.json() as any;
  assert.equal(r.status, 200);
  assert.equal(j.model, 'flux-2-klein-4b'); assert.equal(j.width, 1024); assert.equal(j.height, 576); assert.equal(j.seedHonored, true);
  assert.match(m.calls[0].url, /flux-2-klein-4b$/);
  assert.deepEqual([m.calls[0].form!.width, m.calls[0].form!.height, m.calls[0].form!.seed], ['1024', '576', '42']);
});

test('if klein fails the route falls back to FLUX schnell (square, no seed)', async () => {
  withCf();
  const m = mockCloudflare((c) => c.url.includes('klein') ? { ok: false, status: 400, body: { errors: [{ message: 'nope' }] } } : { ok: true, body: { result: { image: JPEG } } });
  const r = await postTo('/api/generate-backdrop', { prompt: 'a library', seed: 42 });
  m.restore();
  const j = await r.json() as any;
  assert.equal(j.model, 'flux-1-schnell'); assert.equal(j.seedHonored, false); assert.equal(j.width, 1024); assert.equal(j.height, 1024);
  assert.equal(m.calls[1].json!.seed, undefined);
});

test('edit-image sends the reference image, the instruction and the same seed to klein', async () => {
  withCf();
  const m = mockCloudflare(() => ({ ok: true, body: { result: { image: JPEG } } }));
  const r = await postTo('/api/edit-image', { prompt: 'Add a professor.', image: IMG, seed: 77, width: 1024, height: 576 });
  m.restore();
  const j = await r.json() as any;
  assert.equal(r.status, 200); assert.equal(j.method, 'edit'); assert.equal(j.model, 'flux-2-klein-4b');
  const f = m.calls[0].form!;
  assert.equal(f.prompt, 'Add a professor.'); assert.equal(f.seed, '77'); assert.equal(f.width, '1024');
  assert.ok(f.input_image_0 instanceof Blob);
});

test('edit-image validates input and reports edit_unavailable so the client can fall back', async () => {
  withCf();
  assert.equal((await postTo('/api/edit-image', { image: IMG })).status, 400);
  assert.equal((await postTo('/api/edit-image', { prompt: 'x', image: 'not-an-image' })).status, 400);
  const m = mockCloudflare(() => ({ ok: false, status: 500, body: { errors: [{ message: 'boom' }] } }));
  const r = await postTo('/api/edit-image', { prompt: 'x', image: IMG });
  m.restore();
  assert.equal(r.status, 502); assert.equal((await r.json() as any).code, 'edit_unavailable');
  delete process.env.CLOUDFLARE_ACCOUNT_ID; delete process.env.CLOUDFLARE_API_TOKEN;
  assert.equal((await postTo('/api/edit-image', { prompt: 'x', image: IMG })).status, 503);
});

test('edit-image is behind the access code (a throwaway test value)', async () => {
  process.env.APP_ACCESS_CODE = 'test-only-code';
  assert.equal((await postTo('/api/edit-image', { prompt: 'x', image: IMG })).status, 401);
  delete process.env.APP_ACCESS_CODE;
});

test('edit-image takes up to four reference images: image 1 (the anchor photo) is input_image_0, image 2 is input_image_1', async () => {
  withCf();
  const m = mockCloudflare(() => ({ ok: true, body: { result: { image: JPEG } } }));
  const r = await postTo('/api/edit-image', { prompt: 'Image 1 is the person. A classroom.', images: [IMG, IMG], seed: 7, width: 1024, height: 576 });
  m.restore();
  assert.equal(r.status, 200);
  const f = m.calls[0].form!;
  assert.ok(f.input_image_0 && f.input_image_1, 'both references are sent');
  assert.equal(f.input_image_2, undefined);
  assert.equal(f.seed, '7');
});

test('edit-image still accepts the single `image` field, and rejects five references or a bad one', async () => {
  withCf();
  const m = mockCloudflare(() => ({ ok: true, body: { result: { image: JPEG } } }));
  const one = await postTo('/api/edit-image', { prompt: 'x', image: IMG });
  assert.equal(one.status, 200);
  assert.ok(m.calls[0].form!.input_image_0);
  const five = await postTo('/api/edit-image', { prompt: 'x', images: [IMG, IMG, IMG, IMG, IMG] });
  assert.equal(five.status, 400);
  const bad = await postTo('/api/edit-image', { prompt: 'x', images: [IMG, 'not-an-image'] });
  assert.equal(bad.status, 400);
  m.restore();
  assert.equal(m.calls.length, 1, 'no Cloudflare call was made for the rejected requests');
});

const OUTLINE = JSON.stringify([
  { caption: 'The hook', narration: 'It starts here.', scene: 'a student at a desk at night' },
  { caption: 'The build', narration: 'We built it.', scene: 'a bright classroom with a whiteboard' },
  { caption: 'The result', narration: 'It works.', scene: 'a proud student holding a laptop' },
]);

test('outline: a text model on the same Cloudflare token writes clean slides', async () => {
  withCf();
  const m = mockCloudflare(() => ({ ok: true, body: { result: { response: `Here you go:\n${OUTLINE}\nEnjoy` } } }));
  const r = await postTo('/api/outline', { topic: 'My AI class project', audience: 'my professor', tone: 'confident and clear', count: 3 });
  m.restore();
  const j = await r.json() as any;
  assert.equal(r.status, 200); assert.equal(j.source, 'ai'); assert.equal(j.slides.length, 3);
  assert.deepEqual(Object.keys(j.slides[0]).sort(), ['caption', 'narration', 'scene']);
  assert.match(m.calls[0].url, /llama-3\.3-70b/);
  assert.match(JSON.stringify(m.calls[0].json), /my professor/);
});

test('outline: falls back to the smaller model, then reports unavailable; bad input is a 400', async () => {
  withCf();
  const m = mockCloudflare((c) => c.url.includes('70b') ? { ok: false, status: 500, body: { errors: [{ message: 'busy' }] } } : { ok: true, body: { result: { response: OUTLINE } } });
  const r = await postTo('/api/outline', { topic: 'x topic', count: 99 });
  assert.equal(r.status, 200);
  assert.match(m.calls[1].url, /llama-3\.1-8b/);
  m.restore();
  const none = mockCloudflare(() => ({ ok: true, body: { result: { response: 'sorry, I cannot do that' } } }));
  const fail = await postTo('/api/outline', { topic: 'x topic' });
  none.restore();
  assert.equal(fail.status, 502);
  assert.equal(((await fail.json()) as any).code, 'outline_unavailable');
  assert.equal((await postTo('/api/outline', { topic: '   ' })).status, 400);
});

test('cleanOutline trims, caps lengths, drops empty items and limits the count', async () => {
  const { cleanOutline } = await import('../../server');
  const out = cleanOutline([{ caption: 'A'.repeat(100), narration: 'n', scene: 's' }, { caption: '', scene: 'x' }, { caption: 'B', scene: 'y' }, { caption: 'C', scene: 'z' }], 2);
  assert.equal(out.length, 2); assert.equal(out[0].caption.length, 60); assert.equal(out[1].caption, 'B');
  assert.throws(() => cleanOutline('[{"caption":"only one","scene":"x"}]', 5));
});
