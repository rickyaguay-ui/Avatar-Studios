// Orchestration for generating and editing images. The api and the crop are injected so this is testable without a browser.
import type { EditImageRequest, GenerateImageRequest, ImageResult } from '../services/provider';
import type { Result } from '../types';
import { refRule, type Ref } from './anchors';
import type { ImageVersion } from './history';
import { assemblePrompt, type ImageKind, type PromptRecord } from './promptRecord';

export interface ImageApi {
  generateImage(req: GenerateImageRequest): Promise<Result<ImageResult>>;
  editImage(req: EditImageRequest): Promise<Result<ImageResult>>;
}
export type Crop = (dataUrl: string) => Promise<string>;

export const SIZES: Record<ImageKind, { width: number; height: number }> = {
  portrait: { width: 1024, height: 1024 },
  scene: { width: 1024, height: 576 },
};

export type ActionResult = { ok: true; version: Omit<ImageVersion, 'id'>; note: string } | { ok: false; message: string };

/** A scene that came back square (the schnell fallback) is cropped to 16:9. */
async function fit(kind: ImageKind, r: ImageResult, crop: Crop): Promise<string> {
  const square = r.width !== undefined && r.height !== undefined && r.width === r.height;
  return kind === 'scene' && square ? crop(r.imageUrl) : r.imageUrl;
}

/* ---------------- anchor photos (reference images) ---------------- */

/** True when there are reference photos to generate from. One generation, all of them as "image 1", "image 2", ... */
export const wantsAnchor = (refs?: Ref[] | null): boolean => !!refs && refs.length > 0;

/** Reference rules first (what each image is), then the assembled prompt, whose blanks already say "image 1", "image 2". */
export function anchoredPrompt(kind: ImageKind, record: PromptRecord, refs: Ref[]): string {
  return `${refRule(refs)} ${assemblePrompt(kind, record, { anchored: true })}`;
}

/** FLUX.2 klein in multi-reference mode: the anchor photos are the input images, the prompt describes the new picture. */
function generateAnchored(api: ImageApi, kind: ImageKind, record: PromptRecord, refs: Ref[]): Promise<Result<ImageResult>> {
  const { width, height } = SIZES[kind];
  const images = refs.map((r) => r.url);
  return api.editImage({ prompt: anchoredPrompt(kind, record, refs), image: images[0], images, seed: record.seed, width, height });
}

const names = (refs: Ref[]) => refs.map((r) => r.role).join(' + ');

/* ---------------- generate, regenerate, edit ---------------- */

/** First version of an image: generated from the assembled prompt with the record's seed (from the anchor photos when given). */
export async function generateFirst(api: ImageApi, kind: ImageKind, record: PromptRecord, crop: Crop, refs?: Ref[] | null): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  if (wantsAnchor(refs)) {
    const a = await generateAnchored(api, kind, record, refs!);
    if (!a.ok) return { ok: false, message: `Could not use your anchor photos: ${a.message}` };
    return { ok: true, version: { url: a.data.imageUrl, record, label: `Original (from ${names(refs!)})`, method: 'generate', refs: refs! }, note: `One generation from your anchor photos (${names(refs!)}) with ${a.data.model ?? 'FLUX.2 klein'}.` };
  }
  const r = await api.generateImage({ kind, prompt: assemblePrompt(kind, record), seed: record.seed, width, height });
  if (!r.ok) return { ok: false, message: r.message };
  const url = await fit(kind, r.data, crop);
  return { ok: true, version: { url, record, label: 'Original', method: 'generate' }, note: `Generated with ${r.data.model ?? 'FLUX'}.` };
}

/** Regenerates from the (possibly hand-edited) fields with the SAME seed. Uses the same anchor photos again when given. */
export async function regenerate(api: ImageApi, kind: ImageKind, record: PromptRecord, label: string, crop: Crop, refs?: Ref[] | null): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  if (wantsAnchor(refs)) {
    const a = await generateAnchored(api, kind, record, refs!);
    if (!a.ok) return { ok: false, message: `Could not use your anchor photos: ${a.message}` };
    return { ok: true, version: { url: a.data.imageUrl, record, label, method: 'seed', refs: refs! }, note: `Regenerated from your fields and your anchor photos with seed ${record.seed}.` };
  }
  const r = await api.generateImage({ kind, prompt: assemblePrompt(kind, record), seed: record.seed, width, height });
  if (!r.ok) return { ok: false, message: r.message };
  const url = await fit(kind, r.data, crop);
  return { ok: true, version: { url, record, label, method: 'seed' }, note: `Regenerated from your fields with seed ${record.seed}.` };
}

/**
 * Applies a change: true image edit first (the current image goes in as the reference, same seed); if that is unavailable,
 * regenerates from the merged fields with the SAME seed. The record is the merged one either way.
 */
export async function applyChange(
  api: ImageApi, kind: ImageKind, current: { url: string; record: PromptRecord; refs?: Ref[] }, merged: PromptRecord,
  instruction: string, label: string, crop: Crop,
): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  const refs = current.refs;
  const edit = await api.editImage({ prompt: instruction, image: current.url, seed: current.record.seed, width, height });
  if (edit.ok) {
    return { ok: true, version: { url: edit.data.imageUrl, record: merged, label, method: 'edit', refs }, note: `Edited the image itself with ${edit.data.model ?? 'FLUX.2 klein'}; the rest of the picture was kept.` };
  }
  const regen = wantsAnchor(refs)
    ? await generateAnchored(api, kind, merged, refs!)
    : await api.generateImage({ kind, prompt: assemblePrompt(kind, merged), seed: merged.seed, width, height });
  if (!regen.ok) return { ok: false, message: `The edit failed (${edit.message}) and so did the same-seed regeneration (${regen.message}).` };
  const url = await fit(kind, regen.data, crop);
  const honored = regen.data.seedHonored ? 'with the same seed' : 'from your fields (this model ignores the seed, so the composition may shift)';
  return { ok: true, version: { url, record: merged, label, method: 'seed', refs }, note: `Image editing was unavailable, so I regenerated ${honored}.` };
}
