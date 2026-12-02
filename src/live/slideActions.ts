// Generating one slide's picture and narration. The api is injected so this is testable without a browser or the network.
import type { SpeakRequest } from '../services/provider';
import type { Result } from '../types';
import { primaryPerson, resolveFields, type Anchors, type Notes, type Ref } from './anchors';
import { anchoredPrompt, type Crop, type ImageApi } from './imageActions';
import { assemblePrompt, type PromptRecord } from './promptRecord';
import { slidePrompt, type Deck, type Slide } from './slides';

export const SLIDE_SIZE = { width: 1024, height: 576 } as const;

export interface AnchorCtx { anchors: Anchors; on: boolean; notes?: Notes }

export interface SlidePlan { prompt: string; refs: Ref[]; record: PromptRecord | null }

/** What one slide will send: the prompt and which anchor photos go in as image 1, image 2, ... A slide in "blanks" mode resolves its
 *  {me}/{professor}/{place} names and assembles in the fixed order; a plain-text slide uses its description with the locked look. */
export function planSlide(deck: Deck, slide: Pick<Slide, 'scene' | 'seed' | 'fields'>, ctx: AnchorCtx): SlidePlan {
  if (slide.fields) {
    const withLook = { ...slide.fields, style: slide.fields.style?.trim() ? slide.fields.style : deck.style };
    const { fields, refs } = resolveFields(withLook, ctx.anchors, ctx.on, ctx.notes);
    const record: PromptRecord = { ...fields, camera: fields.camera || 'medium shot', seed: slide.seed };
    return { record, refs, prompt: refs.length ? anchoredPrompt('scene', record, refs) : assemblePrompt('scene', record) };
  }
  const person = deck.withPerson ? primaryPerson(ctx.anchors, ctx.on, ctx.notes) : null;
  return { record: null, refs: person ? [person] : [], prompt: slidePrompt(deck, slide, !!person) };
}

export type SlideImageResult = { ok: true; image: string; anchored: boolean } | { ok: false; message: string };

/** One slide's picture, in ONE generation. With anchor photos they go in as image 1, image 2, ... (FLUX.2 klein multi-reference). */
export async function generateSlideImage(api: ImageApi, deck: Deck, slide: Pick<Slide, 'scene' | 'seed' | 'fields'>, ctx: AnchorCtx, crop: Crop): Promise<SlideImageResult> {
  const empty = slide.fields ? !Object.values(slide.fields).some((v) => (v ?? '').trim()) : !slide.scene.trim();
  if (empty) return { ok: false, message: 'Describe the picture for this slide first.' };
  const plan = planSlide(deck, slide, ctx);
  if (plan.refs.length) {
    const images = plan.refs.map((r) => r.url);
    const r = await api.editImage({ prompt: plan.prompt, image: images[0], images, seed: slide.seed, ...SLIDE_SIZE });
    if (!r.ok) return { ok: false, message: `Could not use your anchor photos: ${r.message}` };
    return { ok: true, image: r.data.imageUrl, anchored: true };
  }
  const r = await api.generateImage({ kind: 'scene', prompt: plan.prompt, seed: slide.seed, ...SLIDE_SIZE });
  if (!r.ok) return { ok: false, message: r.message };
  const square = r.data.width !== undefined && r.data.width === r.data.height;
  return { ok: true, image: square ? await crop(r.data.imageUrl) : r.data.imageUrl, anchored: false };
}

export interface SpeakApi { speak(req: SpeakRequest): Promise<Result<{ audioUrl: string }>> }

/** One slide's narration clip (ElevenLabs through the server). */
export async function generateNarration(api: SpeakApi, text: string, ctx: Omit<SpeakRequest, 'text'>): Promise<Result<{ audioUrl: string }>> {
  const t = text.trim();
  if (!t) return { ok: false, code: 'error', message: 'This slide has no narration to speak.' };
  return api.speak({ ...ctx, text: t });
}

/** Browser only: how long a clip lasts. Falls back to a words-per-minute estimate if the clip's metadata cannot be read. */
export function audioDurationMs(url: string, fallbackText = ''): Promise<number> {
  const estimate = () => Math.max(1500, Math.round((fallbackText.trim().split(/\s+/).filter(Boolean).length || 5) * 380));
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') { resolve(estimate()); return; }
    const a = new Audio();
    const done = (ms: number) => { a.onloadedmetadata = null; a.onerror = null; resolve(ms); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration * 1000) : estimate());
    a.onerror = () => done(estimate());
    setTimeout(() => done(estimate()), 8000);
    a.src = url;
  });
}

/** Total characters that will be sent to the voice service for these slides (it counts against the voice plan). */
export const narrationChars = (slides: Pick<Slide, 'narration'>[]): number => slides.reduce((n, s) => n + s.narration.trim().length, 0);
