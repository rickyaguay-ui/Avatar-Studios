// Orchestration for generating and editing images. The api and the crop are injected so this is testable without a browser.
import type { EditImageRequest, GenerateImageRequest, ImageResult } from '../services/provider';
import type { Result } from '../types';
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

/* ---------------- anchor photo ---------------- */

export const ANCHOR_RULE = 'Image 1 shows the real person this picture is about: keep exactly the same face, hair, facial hair and glasses.';

/** An anchor photo is used where a person is in the picture: always for portraits, for scenes only when the record has a subject or action. */
export const wantsAnchor = (kind: ImageKind, record: PromptRecord, anchor?: string | null): boolean =>
  !!anchor && (kind === 'portrait' || !!(record.subject || record.action));

export function anchoredPrompt(kind: ImageKind, record: PromptRecord): string {
  const base = assemblePrompt(kind, record, { anchored: true });
  return kind === 'portrait' ? `${ANCHOR_RULE} ${base}` : `${ANCHOR_RULE} They appear in this scene. ${base}`;
}

/** FLUX.2 klein in multi-reference mode: the anchor photo is image 1, the prompt describes the new picture. */
function generateAnchored(api: ImageApi, kind: ImageKind, record: PromptRecord, anchor: string): Promise<Result<ImageResult>> {
  const { width, height } = SIZES[kind];
  return api.editImage({ prompt: anchoredPrompt(kind, record), image: anchor, images: [anchor], seed: record.seed, width, height });
}

/* ---------------- generate, regenerate, edit ---------------- */

/** First version of an image: generated from the assembled prompt with the record's seed (from the anchor photo when one is given). */
export async function generateFirst(api: ImageApi, kind: ImageKind, record: PromptRecord, crop: Crop, anchor?: string | null): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  if (wantsAnchor(kind, record, anchor)) {
    const a = await generateAnchored(api, kind, record, anchor!);
    if (!a.ok) return { ok: false, message: `Could not use your anchor photo: ${a.message}` };
    return { ok: true, version: { url: a.data.imageUrl, record, label: 'Original (from your photo)', method: 'generate' }, note: `Generated from your anchor photo with ${a.data.model ?? 'FLUX.2 klein'}.` };
  }
  const r = await api.generateImage({ kind, prompt: assemblePrompt(kind, record), seed: record.seed, width, height });
  if (!r.ok) return { ok: false, message: r.message };
  const url = await fit(kind, r.data, crop);
  return { ok: true, version: { url, record, label: 'Original', method: 'generate' }, note: `Generated with ${r.data.model ?? 'FLUX'}.` };
}

/** Regenerates from the (possibly hand-edited) fields with the SAME seed. Uses the anchor photo again when one is given. */
export async function regenerate(api: ImageApi, kind: ImageKind, record: PromptRecord, label: string, crop: Crop, anchor?: string | null): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  if (wantsAnchor(kind, record, anchor)) {
    const a = await generateAnchored(api, kind, record, anchor!);
    if (!a.ok) return { ok: false, message: `Could not use your anchor photo: ${a.message}` };
    return { ok: true, version: { url: a.data.imageUrl, record, label, method: 'seed' }, note: `Regenerated from your fields and your anchor photo with seed ${record.seed}.` };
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
  api: ImageApi, kind: ImageKind, current: { url: string; record: PromptRecord }, merged: PromptRecord,
  instruction: string, label: string, crop: Crop, anchor?: string | null,
): Promise<ActionResult> {
  const { width, height } = SIZES[kind];
  const edit = await api.editImage({ prompt: instruction, image: current.url, seed: current.record.seed, width, height });
  if (edit.ok) {
    return { ok: true, version: { url: edit.data.imageUrl, record: merged, label, method: 'edit' }, note: `Edited the image itself with ${edit.data.model ?? 'FLUX.2 klein'}; the rest of the picture was kept.` };
  }
  const regen = wantsAnchor(kind, merged, anchor)
    ? await generateAnchored(api, kind, merged, anchor!)
    : await api.generateImage({ kind, prompt: assemblePrompt(kind, merged), seed: merged.seed, width, height });
  if (!regen.ok) return { ok: false, message: `The edit failed (${edit.message}) and so did the same-seed regeneration (${regen.message}).` };
  const url = await fit(kind, regen.data, crop);
  const honored = regen.data.seedHonored ? 'with the same seed' : 'from your fields (this model ignores the seed, so the composition may shift)';
  return { ok: true, version: { url, record: merged, label, method: 'seed' }, note: `Image editing was unavailable, so I regenerated ${honored}.` };
}
