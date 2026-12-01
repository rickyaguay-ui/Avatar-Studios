// Generating one slide's picture and narration. The api is injected so this is testable without a browser or the network.
import type { SpeakRequest } from '../services/provider';
import type { Result } from '../types';
import type { Crop, ImageApi } from './imageActions';
import { slidePrompt, type Deck, type Slide } from './slides';

export const SLIDE_SIZE = { width: 1024, height: 576 } as const;

export type SlideImageResult = { ok: true; image: string; anchored: boolean } | { ok: false; message: string };

/** One slide's picture. With an anchor photo and "person in every slide" on, the photo goes in as image 1 (true multi-reference). */
export async function generateSlideImage(api: ImageApi, deck: Deck, slide: Pick<Slide, 'scene' | 'seed'>, anchor: string | null, crop: Crop): Promise<SlideImageResult> {
  if (!slide.scene.trim()) return { ok: false, message: 'Describe the picture for this slide first.' };
  const anchored = !!anchor && deck.withPerson;
  const prompt = slidePrompt(deck, slide, anchored);
  if (anchored) {
    const r = await api.editImage({ prompt, image: anchor!, images: [anchor!], seed: slide.seed, ...SLIDE_SIZE });
    if (!r.ok) return { ok: false, message: `Could not use your anchor photo: ${r.message}` };
    return { ok: true, image: r.data.imageUrl, anchored: true };
  }
  const r = await api.generateImage({ kind: 'scene', prompt, seed: slide.seed, ...SLIDE_SIZE });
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
