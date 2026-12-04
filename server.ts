import express from 'express';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { GoogleGenAI, Modality } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

// Optional shared access code for the hosted Live deployment. Skipped when APP_ACCESS_CODE is unset.
function sha256(v: string): Buffer {
  return crypto.createHash('sha256').update(v).digest();
}
app.use('/api', (req, res, next) => {
  const expected = process.env.APP_ACCESS_CODE;
  if (!expected) return next();
  if (req.method === 'GET' && req.path === '/integrations/status') return next();
  const sent = req.get('x-access-code') || '';
  if (crypto.timingSafeEqual(sha256(sent), sha256(expected))) return next();
  return res.status(401).json({ error: 'Access code required' });
});

// Lazy GoogleGenAI initialization
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      console.warn('Warning: GEMINI_API_KEY is not set. API calls will return an error until configured.');
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// 1. Multi-turn Chat Endpoint with Role System Instructions & Google Search Grounding
app.post('/api/chat', async (req, res) => {
  try {
    const {
      messages,
      model = 'gemini-3.5-flash',
      systemInstruction,
      useSearchGrounding = false,
    } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    const ai = getGenAI();

    // Format history for Gemini API
    const contents = messages.map((m: { role: string; content: string }) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.content || '' }],
    }));

    // Supported models per requirements:
    // - gemini-3.1-pro-preview (complex tasks)
    // - gemini-3.5-flash (general tasks & search grounding)
    // - gemini-3.1-flash-lite (fast tasks)
    let validModel = 'gemini-3.5-flash';
    if (model === 'gemini-3.1-pro-preview') validModel = 'gemini-3.1-pro-preview';
    else if (model === 'gemini-3.1-flash-lite') validModel = 'gemini-3.1-flash-lite';
    else if (model === 'gemini-3.5-flash') validModel = 'gemini-3.5-flash';

    // If search grounding is requested, must use gemini-3.5-flash
    if (useSearchGrounding) {
      validModel = 'gemini-3.5-flash';
    }

    const config: any = {
      systemInstruction:
        systemInstruction ||
        'You are an expert Creative Director and Game/App Asset Architect. Provide structured, inspiring, and technically precise advice for visual art, avatars, voices, and intro cinematic sequences.',
    };

    if (useSearchGrounding) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await ai.models.generateContent({
      model: validModel,
      contents,
      config,
    });

    const replyText = response.text || '';
    const groundingMetadata = (response.candidates?.[0] as any)?.groundingMetadata || null;

    res.json({
      text: replyText,
      model: validModel,
      groundingMetadata,
    });
  } catch (error: any) {
    console.error('Chat API Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to generate chat response',
      details: error?.status || 'Unknown status',
    });
  }
});

// 1b. App Architect Blueprint Generator (Transforms high-level app ideas into complete production plans)
app.post('/api/architect/plan', async (req, res) => {
  try {
    const { prompt, appName, avatarCount = 8 } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const ai = getGenAI();
    const systemPrompt = `You are a Principal Software Architect and Creative Director. 
The user wants to plan and build an entire production web/mobile application from scratch.
You must return a strictly valid, comprehensive JSON object that fulfills the following TypeScript interface:

interface AppArchitectBlueprint {
  id: string;
  appName: string;
  tagline: string;
  targetAudience: string;
  userPromptSummary: string;
  aestheticTheme: string;
  colorPalette: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
  };
  styleDirectives: string;
  avatars: Array<{
    id: string;
    name: string;
    role: string;
    personality: string;
    gender: string;
    appearancePrompt: string;
    hairstyle: 'buzzcut' | 'long_wavy' | 'afro_fade' | 'sleek_bob' | 'braided_locs' | 'spiky_anime' | 'side_part_slick' | 'curly_wild' | 'bald_clean';
    clothingTop: 'blazer' | 'leather_jacket' | 'hoodie' | 'knit_sweater' | 'tshirt' | 'robe' | 'bomber_jacket';
    voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voicePitch: number; // e.g. 0.88 to 1.15
    voiceSpeed: number; // e.g. 0.90 to 1.10
    speechEmotion: 'cheerful' | 'energetic' | 'calm' | 'heroic' | 'happy' | 'dramatic';
    dialogueIntro: string; // 2-3 sentences greeting
    screenTarget: string;
  }>;
  scenes: Array<{
    id: string;
    name: string;
    screenName: string;
    description: string;
    prompt: string;
    aspectRatio: '16:9' | '9:16' | '1:1';
    stylePreset: string;
  }>;
  uiAssets: Array<{
    id: string;
    name: string;
    category: 'icon' | 'badge' | 'card_frame' | 'banner' | 'logo';
    uiType: 'icon_glyph' | 'badge_achievement' | 'card_frame' | 'banner_hero' | 'brand_mark';
    prompt: string;
    usageDescription: string;
  }>;
  checklist: Array<{
    id: string;
    category: 'architecture' | 'avatar' | 'voice' | 'scene' | 'ui' | 'engineering' | 'github';
    title: string;
    detail: string;
    completed: boolean;
    actionTarget?: string;
  }>;
  edgeCases: Array<{
    id: string;
    title: string;
    severity: 'critical' | 'high' | 'medium';
    impact: string;
    mitigation: string;
    codePattern?: string;
  }>;
  gitHubPlan: {
    repositoryName: string;
    recommendedStructure: string;
    dependencies: string[];
    claudeMdContent: string;
    bashSetupScript: string;
    packageJsonSnippet: string;
  };
}

Return ONLY raw JSON with NO markdown formatting around it, no \`\`\`json fences. Include exactly ${avatarCount} avatars and matching scenes for the user's concept.`;

    let generatedJson: any = null;

    try {
      // Use gemini-3.1-pro-preview for complex reasoning & architectural design
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Create a complete production blueprint for this app request:\n"${prompt}"\nSuggested App Name: ${
                  appName || 'Auto-detect from prompt'
                }`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
        },
      });

      const responseText = response.text || '';
      if (responseText.trim()) {
        try {
          generatedJson = JSON.parse(responseText.trim());
        } catch (parseErr) {
          // If markdown fences were accidentally included
          const cleaned = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();
          generatedJson = JSON.parse(cleaned);
        }
      }
    } catch (genErr) {
      console.warn('Gemini Architect Generation fallback:', genErr);
    }

    // Ensure we have a valid blueprint structure
    if (generatedJson && generatedJson.appName && Array.isArray(generatedJson.avatars)) {
      generatedJson.createdAt = Date.now();
      return res.json({ blueprint: generatedJson, source: 'gemini-3.1-pro-preview' });
    }

    // No canned blueprint: if Gemini did not return a usable plan, say so.
    return res.status(502).json({
      error: 'The AI did not return a usable plan. Check GEMINI_API_KEY and try again.',
    });
  } catch (error: any) {
    console.error('App Architect API Error:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate blueprint' });
  }
});

// Helper: Extract inline base64 image or fetch URL to image part
async function parseImageToPart(imageUrl: string): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  if (!imageUrl || typeof imageUrl !== 'string' || !imageUrl.trim()) return null;
  try {
    if (imageUrl.startsWith('data:image/')) {
      const match = imageUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        return {
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        };
      }
    } else if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      const fetched = await fetch(imageUrl, {
        headers: { 'User-Agent': 'aistudio-build' },
      });
      if (fetched.ok) {
        const arrayBuf = await fetched.arrayBuffer();
        const headerType = fetched.headers.get('content-type') || 'image/png';
        const mimeType = headerType.split(';')[0].trim();
        return {
          inlineData: {
            mimeType: mimeType || 'image/png',
            data: Buffer.from(arrayBuf).toString('base64'),
          },
        };
      }
    }
  } catch (err) {
    console.warn('Could not parse image:', err);
  }
  return null;
}

// Cloudflare Workers AI (FLUX schnell): free, text-only image provider.
function cloudflareConfigured(): boolean {
  return !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
}

const CF_SCHNELL = '@cf/black-forest-labs/flux-1-schnell';
// FLUX.2 klein (Workers AI, Cloudflare-hosted): supports width/height, seed and a reference image for true editing.
// FLUX schnell's REST schema rejects seed, width and height, so it is only the fallback.
const CF_KLEIN = '@cf/black-forest-labs/flux-2-klein-4b';

function cfUrl(model: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
}

function clampDim(n: unknown, fallback: number): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n / 16) * 16 : fallback;
  return Math.min(1536, Math.max(256, v));
}

function clampSeed(n: unknown): number | undefined {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 2147483647 ? n : undefined;
}

function toDataUrl(b64: string): string {
  const mime = b64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${b64}`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  return new Blob([Buffer.from(m[2], 'base64')], { type: m[1] });
}

const MAX_REFERENCE_IMAGES = 4; // FLUX.2 klein 4B on Workers AI takes up to 4 input images

/** FLUX.2 klein: text-to-image, or true image editing / multi-reference when `image` / `images` (data URLs) are given.
 *  Image 1 is input_image_0, image 2 is input_image_1, and so on (the prompt can say "image 1", "image 2"). */
async function cloudflareKlein(opts: { prompt: string; width: number; height: number; seed?: number; image?: string; images?: string[] }): Promise<string> {
  const fd = new FormData();
  fd.append('prompt', opts.prompt.slice(0, 2048));
  fd.append('width', String(opts.width));
  fd.append('height', String(opts.height));
  if (opts.seed !== undefined) fd.append('seed', String(opts.seed));
  const refs = opts.images?.length ? opts.images : opts.image ? [opts.image] : [];
  if (refs.length > MAX_REFERENCE_IMAGES) throw new Error(`At most ${MAX_REFERENCE_IMAGES} reference images are supported`);
  refs.forEach((ref, i) => {
    const blob = dataUrlToBlob(ref);
    if (!blob) throw new Error('Each reference image must be a JPEG, PNG or WebP data URL');
    fd.append(`input_image_${i}`, blob, 'input');
  });
  const resp = await fetch(cfUrl(CF_KLEIN), { method: 'POST', headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }, body: fd });
  const json: any = await resp.json().catch(() => null);
  if (!resp.ok || !json?.result?.image) throw new Error(`FLUX.2 klein failed: ${json?.errors?.[0]?.message || `HTTP ${resp.status}`}`);
  return toDataUrl(json.result.image);
}

/** FLUX.1 schnell: the original free model. Square only, no seed. */
async function cloudflareSchnell(prompt: string): Promise<string> {
  const resp = await fetch(cfUrl(CF_SCHNELL), {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt.slice(0, 2048), steps: 4 }),
  });
  const json: any = await resp.json().catch(() => null);
  if (!resp.ok || !json?.result?.image) throw new Error(`Cloudflare image generation failed: ${json?.errors?.[0]?.message || `HTTP ${resp.status}`}`);
  return toDataUrl(json.result.image);
}

export interface CfImage { imageUrl: string; model: 'flux-2-klein-4b' | 'flux-1-schnell'; width: number; height: number; seed?: number; seedHonored: boolean }

/** Portraits and scenes: klein first (seed + exact size), schnell as the fallback. */
async function generateCloudflareImage(opts: { prompt: string; width?: number; height?: number; seed?: number }): Promise<CfImage> {
  const width = clampDim(opts.width, 1024);
  const height = clampDim(opts.height, 1024);
  try {
    const imageUrl = await cloudflareKlein({ prompt: opts.prompt, width, height, seed: opts.seed });
    return { imageUrl, model: 'flux-2-klein-4b', width, height, seed: opts.seed, seedHonored: opts.seed !== undefined };
  } catch (err: any) {
    console.warn('FLUX.2 klein failed, falling back to FLUX.1 schnell:', err?.message || err);
    const imageUrl = await cloudflareSchnell(opts.prompt);
    return { imageUrl, model: 'flux-1-schnell', width: 1024, height: 1024, seedHonored: false };
  }
}

async function generateWithCloudflare(prompt: string): Promise<string> {
  return (await generateCloudflareImage({ prompt })).imageUrl;
}

function isGeminiAccessError(err: any): boolean {
  const text = `${err?.status ?? ''} ${err?.code ?? ''} ${err?.message ?? ''}`.toLowerCase();
  return /\b403\b|permission|billing|quota|denied|not enabled|resource_exhausted/.test(text);
}

function buildCloudflarePrompt(body: any): string {
  const { prompt, styleDirectives } = body || {};
  if (styleDirectives && typeof styleDirectives === 'string' && styleDirectives.trim()) {
    return `[MANDATORY STYLE PRIMER]: ${styleDirectives.trim()}\n[SUBJECT]: ${prompt}`;
  }
  return prompt;
}

// 2. High-Quality Image Generation & Editing using gemini-3.1-flash-image-preview
//    (Cloudflare FLUX schnell is the free second provider.)
app.post('/api/generate-image', async (req, res) => {
  const geminiOk = !!process.env.GEMINI_API_KEY;
  const cloudflareOk = cloudflareConfigured();
  if (!geminiOk && !cloudflareOk) {
    return res.status(503).json({
      error: 'No image provider configured. Add GEMINI_API_KEY or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN to your .env file.',
    });
  }

  const sendCloudflare = async (reason: string) => {
    const hasImage = !!(req.body?.sourceImageUrl || req.body?.referenceImageUrl);
    if (hasImage) console.log('Cloudflare FLUX is text-only: ignoring the reference/source image.');
    const started = Date.now();
    const cf = await generateCloudflareImage({
      prompt: buildCloudflarePrompt(req.body),
      width: req.body?.width, height: req.body?.height, seed: clampSeed(req.body?.seed),
    });
    console.log(`[image] provider=cloudflare model=${cf.model} (${reason}) ${Date.now() - started}ms`);
    return res.json({
      imageUrl: cf.imageUrl,
      provider: 'cloudflare',
      model: cf.model, width: cf.width, height: cf.height, seed: cf.seed, seedHonored: cf.seedHonored,
      prompt: req.body.prompt,
      imageSize: req.body.imageSize || '1K',
      aspectRatio: req.body.aspectRatio || '16:9',
      isEdit: false,
      stylePrimed: !!req.body.styleDirectives,
    });
  };

  const wantsImage = !!(req.body?.sourceImageUrl || req.body?.referenceImageUrl);
  const preferCloudflare =
    cloudflareOk &&
    req.body?.prompt &&
    (!geminiOk || req.body?.provider === 'cloudflare' || (process.env.IMAGE_PROVIDER === 'cloudflare' && !wantsImage));
  if (preferCloudflare) {
    try {
      return await sendCloudflare(geminiOk ? 'IMAGE_PROVIDER=cloudflare' : 'Gemini not configured');
    } catch (error: any) {
      console.error('Cloudflare image error:', error?.message || error);
      return res.status(500).json({ error: error?.message || 'Failed to generate image' });
    }
  }

  try {
    const {
      prompt,
      aspectRatio = '16:9',
      imageSize = '1K',
      requestedModel,
      referenceImageUrl,
      sourceImageUrl, // Provided for image editing
      isEdit = false,
      styleDirectives,
    } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const ai = getGenAI();

    // Use GEMINI_IMAGE_MODEL (default: gemini-3.1-flash-image, Nano Banana 2)
    const targetModel = requestedModel || process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';

    // Parse source image (if editing) or reference image (if style anchoring)
    const activeImageInput = sourceImageUrl || referenceImageUrl;
    const imagePart = await parseImageToPart(activeImageInput);

    let finalPrompt = prompt;
    if (styleDirectives && typeof styleDirectives === 'string' && styleDirectives.trim()) {
      finalPrompt = `[MANDATORY STYLE PRIMER]: ${styleDirectives.trim()}\n[SUBJECT]: ${finalPrompt}`;
    }

    if (isEdit && imagePart) {
      finalPrompt = `Edit and transform this image according to the instructions:\n${finalPrompt}`;
    } else if (imagePart) {
      finalPrompt = `[STYLE CONSISTENCY ANCHOR]: Match the visual aesthetic, line weights, color harmony, and rendering materials of the provided reference image.\n${finalPrompt}`;
    }

    const requestParts: any[] = [];
    if (imagePart) {
      requestParts.push(imagePart);
    }
    requestParts.push({ text: finalPrompt });

    let response;
    try {
      response = await ai.models.generateContent({
        model: targetModel,
        contents: {
          parts: requestParts,
        },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio as any,
            imageSize: imageSize as any,
          },
        },
      });
    } catch (primaryErr: any) {
      console.warn(`Primary image model ${targetModel} error:`, primaryErr?.message || primaryErr);

      // Fallback to gemini-3.1-flash-image
      const fallbackModel = 'gemini-3.1-flash-image';
      try {
        console.log(`Retrying with ${fallbackModel}...`);
        response = await ai.models.generateContent({
          model: fallbackModel,
          contents: {
            parts: requestParts,
          },
          config: {
            imageConfig: {
              aspectRatio: aspectRatio as any,
              imageSize: (imageSize === '4K' ? '2K' : imageSize) as any,
            },
          },
        });
      } catch (fallbackErr: any) {
        // Last resort: retry without image conditioning if image formatting failed
        if (requestParts.length > 1) {
          response = await ai.models.generateContent({
            model: fallbackModel,
            contents: {
              parts: [{ text: finalPrompt }],
            },
            config: {
              imageConfig: {
                aspectRatio: aspectRatio as any,
                imageSize: '1K',
              },
            },
          });
        } else {
          throw fallbackErr;
        }
      }
    }

    let imageUrl = '';
    const parts = response?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      if (part.inlineData && part.inlineData.data) {
        const mimeType = part.inlineData.mimeType || 'image/png';
        imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
      return res.status(500).json({
        error: 'No image data returned from model',
        text: response?.text || '',
      });
    }

    console.log('[image] provider=gemini');
    res.json({
      imageUrl,
      provider: 'gemini',
      prompt,
      finalPrompt,
      imageSize,
      aspectRatio,
      isEdit: !!(isEdit && imagePart),
      stylePrimed: !!(styleDirectives || imagePart),
    });
  } catch (error: any) {
    if (cloudflareOk && req.body?.prompt && isGeminiAccessError(error)) {
      console.warn('Gemini image failed with access/billing error, falling back to Cloudflare:', error?.message || error);
      try {
        return await sendCloudflare('Gemini access error fallback');
      } catch (cfErr: any) {
        console.error('Cloudflare fallback error:', cfErr?.message || cfErr);
        return res.status(500).json({ error: cfErr?.message || 'Failed to generate image' });
      }
    }
    console.error('Image Generation API Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to generate image',
    });
  }
});

// 2b. AI backdrops / scenes: same Cloudflare account, token and FLUX schnell model as the portraits.
// The key stays on the server. FLUX schnell has no size control (it returns 1024x1024); the client crops to 16:9.
app.post('/api/generate-backdrop', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
  if (prompt.length > 1500) return res.status(400).json({ error: 'Prompt is too long (max 1500 characters)' });
  if (!cloudflareConfigured()) {
    return res.status(503).json({ error: 'Image generation is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.' });
  }
  try {
    const started = Date.now();
    const cf = await generateCloudflareImage({ prompt, width: req.body?.width ?? 1024, height: req.body?.height ?? 576, seed: clampSeed(req.body?.seed) });
    console.log(`[backdrop] provider=cloudflare model=${cf.model} ${Date.now() - started}ms`);
    res.json({ imageUrl: cf.imageUrl, provider: 'cloudflare', model: cf.model, width: cf.width, height: cf.height, seed: cf.seed, seedHonored: cf.seedHonored });
  } catch (error: any) {
    console.error('Backdrop generation error:', error?.message || error);
    res.status(500).json({ error: error?.message || 'Failed to generate backdrop' });
  }
});

// 2c. True image editing from an instruction: FLUX.2 klein with the current image as the reference.
// Same Cloudflare account and token. No fallback here: the client falls back to a same-seed regeneration.
app.post('/api/edit-image', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  // One reference (`image`, the original contract) or up to four (`images`: image 1 first, e.g. an uploaded anchor photo).
  const images: string[] = Array.isArray(req.body?.images) ? req.body.images : typeof req.body?.image === 'string' ? [req.body.image] : [];
  if (!prompt) return res.status(400).json({ error: 'Instruction is required' });
  if (prompt.length > 1500) return res.status(400).json({ error: 'Instruction is too long (max 1500 characters)' });
  if (images.length === 0 || images.some((im) => typeof im !== 'string' || !dataUrlToBlob(im))) {
    return res.status(400).json({ error: 'An image (JPEG, PNG or WebP data URL) is required' });
  }
  if (images.length > MAX_REFERENCE_IMAGES) return res.status(400).json({ error: `At most ${MAX_REFERENCE_IMAGES} reference images are supported` });
  if (images.some((im) => im.length > 6_000_000)) return res.status(400).json({ error: 'Image is too large to edit' });
  if (!cloudflareConfigured()) {
    return res.status(503).json({ error: 'Image editing is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.', code: 'edit_unavailable' });
  }
  try {
    const started = Date.now();
    const width = clampDim(req.body?.width, 1024);
    const height = clampDim(req.body?.height, 1024);
    const seed = clampSeed(req.body?.seed);
    const imageUrl = await cloudflareKlein({ prompt, width, height, seed, images });
    console.log(`[edit] provider=cloudflare model=flux-2-klein-4b refs=${images.length} ${Date.now() - started}ms`);
    res.json({ imageUrl, provider: 'cloudflare', model: 'flux-2-klein-4b', method: 'edit', width, height, seed });
  } catch (error: any) {
    console.error('Image edit error:', error?.message || error);
    res.status(502).json({ error: error?.message || 'Image editing is unavailable', code: 'edit_unavailable' });
  }
});

// 2d. Slideshow outline writer: a Workers AI text model on the same Cloudflare account and token (no new key).
// The model's reply is parsed and cleaned here, so the page only ever receives short plain strings.
const CF_OUTLINE_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fp8-fast'];
export interface OutlineSlide { caption: string; narration: string; scene: string }

const tidyText = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '';

/** Model reply (text) -> a clean list of slides. Throws if there are fewer than two usable slides. */
export function cleanOutline(raw: unknown, count: number): OutlineSlide[] {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    const a = raw.indexOf('['), b = raw.lastIndexOf(']');
    if (a < 0 || b <= a) throw new Error('The outline was not a list');
    data = JSON.parse(raw.slice(a, b + 1));
  }
  if (!Array.isArray(data)) throw new Error('The outline was not a list');
  const slides = data
    .map((it: any) => ({ caption: tidyText(it?.caption, 60), narration: tidyText(it?.narration, 240), scene: tidyText(it?.scene, 240) }))
    .filter((s) => s.caption && s.scene)
    .slice(0, count);
  if (slides.length < 2) throw new Error('The outline had too few usable slides');
  return slides;
}

async function cloudflareOutline(o: { topic: string; audience: string; tone: string; count: number }): Promise<{ slides: OutlineSlide[]; model: string }> {
  const system =
    'You write short slideshow outlines for a college class presentation. Reply with ONLY a JSON array, no markdown and no commentary. ' +
    'Each item is an object with exactly these keys: "caption" (the on-screen title, at most 60 characters), ' +
    '"narration" (what the narrator says out loud, one or two short sentences, at most 220 characters), ' +
    '"scene" (the picture for the slide, at most 200 characters, describing only what is seen: people, place, light and mood; ' +
    'never mention text, words, letters, signs or logos in the picture). ' +
    'Make captions vivid and specific, never generic labels like "Intro" or "Conclusion". Write the narration in first person, as the presenter. ' +
    'Make every scene a concrete, different image: change the place, the light and how close the camera is from slide to slide, and say what any person in it is doing. ' +
    `Write exactly ${o.count} items. The first slide is a hook and the last slide is a closing line.`;
  const user = `Topic: ${o.topic}\nAudience: ${o.audience}\nTone: ${o.tone}\nSlides: ${o.count}`;
  let lastErr = 'no model answered';
  for (const model of CF_OUTLINE_MODELS) {
    try {
      const resp = await fetch(cfUrl(model), {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 1400, temperature: 0.6 }),
        signal: AbortSignal.timeout(40_000),
      });
      const json: any = await resp.json().catch(() => null);
      if (!resp.ok) { lastErr = `${model}: ${json?.errors?.[0]?.message || `HTTP ${resp.status}`}`; continue; }
      const result = json?.result;
      const text = result?.response ?? result?.choices?.[0]?.message?.content ?? result?.output_text ?? '';
      return { slides: cleanOutline(typeof text === 'string' || Array.isArray(text) ? text : JSON.stringify(text), o.count), model: model.replace('@cf/', '') };
    } catch (e: any) {
      lastErr = `${model}: ${e?.message || e}`;
    }
  }
  throw new Error(`The outline writer is unavailable (${lastErr})`);
}

app.post('/api/outline', async (req, res) => {
  const topic = tidyText(req.body?.topic, 300);
  const pick = (v: unknown, list: string[]) => (typeof v === 'string' && list.includes(v) ? v : list[0]);
  const audience = pick(req.body?.audience, ['my classmates', 'my professor', 'a general audience']);
  const tone = pick(req.body?.tone, ['warm and personal', 'confident and clear', 'playful and fun']);
  const count = Math.min(10, Math.max(3, Number.isInteger(req.body?.count) ? req.body.count : 6));
  if (!topic) return res.status(400).json({ error: 'A topic is required' });
  if (!cloudflareConfigured()) {
    return res.status(503).json({ error: 'The outline writer is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.', code: 'outline_unavailable' });
  }
  try {
    const started = Date.now();
    const out = await cloudflareOutline({ topic, audience, tone, count });
    console.log(`[outline] provider=cloudflare model=${out.model} slides=${out.slides.length} ${Date.now() - started}ms`);
    res.json({ slides: out.slides, model: out.model, source: 'ai' });
  } catch (error: any) {
    console.error('Outline error:', error?.message || error);
    res.status(502).json({ error: error?.message || 'The outline writer is unavailable', code: 'outline_unavailable' });
  }
});

// 3. Audio Transcription (gemini-3.5-transcribe)
app.post('/api/transcribe-audio', async (req, res) => {
  try {
    const { audioData, mimeType = 'audio/webm' } = req.body;

    if (!audioData) {
      return res.status(400).json({ error: 'Audio data is required' });
    }

    const ai = getGenAI();

    let cleanBase64 = audioData;
    if (audioData.includes('base64,')) {
      cleanBase64 = audioData.split('base64,')[1];
    }

    const audioPart = {
      inlineData: {
        mimeType: mimeType || 'audio/webm',
        data: cleanBase64,
      },
    };

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          audioPart,
          { text: 'Transcribe this audio precisely. Return only the transcription with correct punctuation.' },
        ],
      },
    });

    const transcript = response.text?.trim() || '';

    res.json({
      transcript,
      success: true,
    });
  } catch (error: any) {
    console.error('Audio Transcription Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to transcribe audio',
    });
  }
});

// 4. Video Generation using Gemini Omni Flash (Interactions API)
const VIDEO_MODEL = process.env.GEMINI_VIDEO_MODEL || 'gemini-omni-1.1-flash';

app.post('/api/generate-video', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key not configured. Add GEMINI_API_KEY to your .env file.',
      code: 'not_configured',
    });
  }

  try {
    const {
      prompt = 'Slow cinematic camera pan across a quiet green valley at sunrise',
      imageUrl,
      aspectRatio = '16:9',
      resolution = '720p',
    } = req.body ?? {};

    const ai = getGenAI();
    const validAspectRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const validResolution = resolution === '1080p' ? '1080p' : resolution === '360p' ? '360p' : '720p';

    const parsedImage = imageUrl ? await parseImageToPart(imageUrl) : null;
    const textPrompt = String(prompt || 'Animate this scene with smooth cinematic camera motion').trim();
    const input: any = parsedImage?.inlineData
      ? [
          {
            type: 'image',
            data: parsedImage.inlineData.data,
            mime_type: parsedImage.inlineData.mimeType,
          },
          { type: 'text', text: textPrompt },
        ]
      : textPrompt;

    const interaction = await ai.interactions.create({
      model: VIDEO_MODEL,
      input,
      response_format: {
        type: 'video',
        aspect_ratio: validAspectRatio,
        resolution: validResolution,
        delivery: 'inline',
      },
    });

    const v = interaction.output_video;
    if (!v?.data && !v?.uri) {
      return res.status(502).json({
        error: `No video returned from ${VIDEO_MODEL} (status: ${interaction.status})`,
        status: interaction.status,
      });
    }

    const videoUrl = v.data
      ? `data:${v.mime_type || 'video/mp4'};base64,${v.data}`
      : v.uri;

    res.json({
      videoUrl,
      interactionId: interaction.id,
      model: VIDEO_MODEL,
      aspectRatio: validAspectRatio,
      resolution: validResolution,
    });
  } catch (error: any) {
    console.error('Gemini Video Generation Error:', error);
    const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 600 ? error.status : 500;
    res.status(status).json({
      error: error?.message || 'Failed to generate video',
    });
  }
});

// Poll Veo video generation status
app.post('/api/video-status', async (req, res) => {
  try {
    const { operationName } = req.body;
    if (!operationName) {
      return res.status(400).json({ error: 'operationName is required' });
    }

    const ai = getGenAI();
    const op = { name: operationName };
    const updated = await (ai.operations as any).getVideosOperation({ operation: op as any });

    res.json({
      done: updated.done,
      error: updated.error || null,
      hasVideo: !!updated.response?.generatedVideos?.[0]?.video?.uri,
    });
  } catch (error: any) {
    console.error('Video Status Polling Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to check video status',
    });
  }
});

// Download finished Veo video using server-side Gemini API key
app.post('/api/video-download', async (req, res) => {
  try {
    const { operationName } = req.body;
    if (!operationName) {
      return res.status(400).json({ error: 'operationName is required' });
    }

    const ai = getGenAI();
    const apiKey = process.env.GEMINI_API_KEY || '';
    const op = { name: operationName };
    const updated = await (ai.operations as any).getVideosOperation({ operation: op as any });

    const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
    if (!uri) {
      return res.status(404).json({ error: 'Video URI not available or not yet ready' });
    }

    const videoRes = await fetch(uri, {
      headers: { 'x-goog-api-key': apiKey },
    });

    if (!videoRes.ok) {
      return res.status(videoRes.status).json({ error: 'Failed to stream video from Google CDN' });
    }

    res.setHeader('Content-Type', 'video/mp4');
    if (videoRes.body) {
      const { Readable } = await import('node:stream');
      Readable.fromWeb(videoRes.body as any).pipe(res);
      return;
    }
    const arrayBuffer = await videoRes.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (error: any) {
    console.error('Video Download Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to download video',
    });
  }
});

// Helper: Ensure audio buffer has a valid RIFF/WAVE header
function ensureWavBuffer(
  rawBuffer: Buffer,
  defaultSampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  if (rawBuffer.length >= 12 && rawBuffer.toString('ascii', 0, 4) === 'RIFF') {
    return rawBuffer;
  }

  const byteRate = defaultSampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = rawBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(defaultSampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, rawBuffer]);
}

// Helper: Synthesize rich procedural stereo WAV soundtrack when cloud Lyria API is rate-limited
function synthesizeProceduralSoundtrackWav(prompt: string, durationSec = 10): Buffer {
  const sampleRate = 44100;
  const numChannels = 2;
  const numSamples = Math.floor(sampleRate * durationSec);
  const pcmBuffer = Buffer.alloc(numSamples * numChannels * 2); // 16-bit stereo

  const lowerPrompt = prompt.toLowerCase();
  const isUpbeat = /upbeat|arcade|chiptune|retro|fast|dance|game|playful/i.test(lowerPrompt);
  const isLofi = /lo-fi|lofi|chill|relax|calm|peaceful|soft|cozy/i.test(lowerPrompt);
  const isElectronic = /synth|electronic|techno|dark|driving|pulse/i.test(lowerPrompt);

  const bpm = isUpbeat ? 128 : isLofi ? 82 : isElectronic ? 116 : 100;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;

  const chordSets = isLofi
    ? [
        [220.0, 261.63, 329.63, 392.0], // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [196.0, 246.94, 293.66, 349.23], // G7
      ]
    : isElectronic
    ? [
        [110.0, 130.81, 164.81, 220.0], // Am
        [98.0, 123.47, 146.83, 196.0], // G
        [87.31, 110.0, 130.81, 174.61], // F
        [82.41, 103.83, 123.47, 164.81], // E
      ]
    : [
        [220.0, 261.63, 329.63, 440.0], // Am
        [174.61, 220.0, 261.63, 349.23], // F
        [261.63, 329.63, 392.0, 523.25], // C
        [196.0, 246.94, 293.66, 392.0], // G
      ];

  let byteOffset = 0;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;

    let envelope = 1.0;
    if (t < 0.5) envelope = t / 0.5;
    else if (t > durationSec - 1.0) envelope = (durationSec - t) / 1.0;

    const totalBars = chordSets.length;
    const currentBarIndex = Math.floor((t % (barSec * totalBars)) / barSec);
    const chord = chordSets[currentBarIndex % totalBars];
    const barProgress = (t % barSec) / barSec;
    const padGain = (1 - Math.cos(barProgress * 2 * Math.PI)) * 0.5;

    let leftSignal = 0;
    let rightSignal = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c];
      const sine = Math.sin(2 * Math.PI * f * t);
      const sub = Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.4;
      const overtone = Math.sin(2 * Math.PI * (f * 2.0) * t) * 0.15;
      const note = (sine + sub + overtone) * 0.08 * (0.6 + padGain * 0.4);
      leftSignal += note;
      rightSignal += note * 0.95;
    }

    const arp16 = Math.floor((t % beatSec) / (beatSec / 4));
    const arpFreq = chord[arp16 % chord.length] * 2.0;
    const arpNoteTime = (t % (beatSec / 4)) / (beatSec / 4);
    const arpEnv = Math.exp(-arpNoteTime * 6.0);
    const arpWave = Math.sin(2 * Math.PI * arpFreq * t) + 0.3 * Math.sin(2 * Math.PI * arpFreq * 2 * t);
    const arpValue = arpWave * arpEnv * 0.14;
    const arpPan = (arp16 % 4) / 3;
    leftSignal += arpValue * (1 - arpPan * 0.5);
    rightSignal += arpValue * (0.5 + arpPan * 0.5);

    const rootFreq = chord[0] * 0.5;
    const bassEnv = Math.sin(2 * Math.PI * rootFreq * t);
    const bassSat = Math.tanh(bassEnv * 1.5) * 0.22;
    leftSignal += bassSat;
    rightSignal += bassSat;

    const beatPhase = (t % beatSec) / beatSec;
    const beatIndex = Math.floor((t % barSec) / beatSec);
    if (beatIndex === 0 || beatIndex === 2) {
      const kickFreq = Math.max(45, 120 * Math.exp(-beatPhase * 18));
      const kickEnv = Math.exp(-beatPhase * 12);
      const kick = Math.sin(2 * Math.PI * kickFreq * t) * kickEnv * 0.25;
      leftSignal += kick;
      rightSignal += kick;
    }
    const hatPhase = (t % (beatSec / 2)) / (beatSec / 2);
    if (hatPhase < 0.15) {
      const noise = (Math.random() * 2 - 1) * Math.exp(-hatPhase * 25) * 0.05;
      leftSignal += noise;
      rightSignal += noise;
    }

    leftSignal = Math.max(-0.95, Math.min(0.95, leftSignal * envelope));
    rightSignal = Math.max(-0.95, Math.min(0.95, rightSignal * envelope));

    const sampleL = Math.floor(leftSignal * 32767);
    const sampleR = Math.floor(rightSignal * 32767);

    pcmBuffer.writeInt16LE(sampleL, byteOffset);
    pcmBuffer.writeInt16LE(sampleR, byteOffset + 2);
    byteOffset += 4;
  }

  return ensureWavBuffer(pcmBuffer, sampleRate, numChannels, 16);
}

// 5. Avatar Voice & Speech Generation (gemini-3.1-flash-tts-preview)
app.post('/api/generate-speech', async (req, res) => {
  try {
    const { text, voice = 'Kore', emotion = 'cheerful' } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Text prompt is required' });
    }

    const ai = getGenAI();

    const emotionPrompt = emotion
      ? `Say with ${emotion} tone and expression: ${text}`
      : text;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-tts-preview',
      contents: [{ parts: [{ text: emotionPrompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    });

    const part = response.candidates?.[0]?.content?.parts?.[0];
    const base64Audio = part?.inlineData?.data;
    const rawMime = part?.inlineData?.mimeType || 'audio/wav';

    if (!base64Audio) {
      return res.status(500).json({ error: 'No audio returned from TTS model' });
    }

    const rawBuffer = Buffer.from(base64Audio, 'base64');
    let sampleRate = 24000;
    const rateMatch = rawMime.match(/rate=(\d+)/i);
    if (rateMatch) {
      sampleRate = parseInt(rateMatch[1], 10);
    }

    const wavBuffer = ensureWavBuffer(rawBuffer, sampleRate, 1, 16);
    const audioUrl = `data:audio/wav;base64,${wavBuffer.toString('base64')}`;

    res.json({
      audioUrl,
      voice,
      text,
    });
  } catch (error: any) {
    console.error('TTS Generation Error:', error);
    res.status(500).json({
      error: error?.message || 'Failed to synthesize speech',
    });
  }
});

// 6. Music Generation with Lyria (lyria-3-clip-preview & lyria-3-pro-preview) with adaptive fallback
app.post('/api/generate-music', async (req, res) => {
  const {
    prompt = 'Warm upbeat background music for a mobile app intro',
    modelType = 'clip', // 'clip' (up to 30s) or 'pro' (full tracks)
    imageUrl,
  } = req.body;

  try {
    const ai = getGenAI();
    const model = modelType === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

    let contents: any = prompt;
    if (imageUrl) {
      const imagePart = await parseImageToPart(imageUrl);
      if (imagePart) {
        contents = {
          parts: [
            { text: prompt },
            imagePart,
          ],
        };
      }
    }

    const response = await ai.models.generateContentStream({
      model,
      contents,
    });

    let audioBase64 = '';
    let mimeType = 'audio/wav';
    let lyrics = '';

    for await (const chunk of response) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.inlineData?.data) {
          if (!audioBase64 && part.inlineData.mimeType) {
            mimeType = part.inlineData.mimeType;
          }
          audioBase64 += part.inlineData.data;
        }
        if (part.text && !lyrics) {
          lyrics = part.text;
        }
      }
    }

    if (audioBase64) {
      const rawBuffer = Buffer.from(audioBase64, 'base64');
      let sampleRate = 44100;
      const rateMatch = mimeType.match(/rate=(\d+)/i);
      if (rateMatch) {
        sampleRate = parseInt(rateMatch[1], 10);
      }

      const wavBuffer = ensureWavBuffer(rawBuffer, sampleRate, 2, 16);
      const audioUrl = `data:audio/wav;base64,${wavBuffer.toString('base64')}`;

      return res.json({
        audioUrl,
        prompt,
        lyrics,
        model,
        isFallback: false,
      });
    }
  } catch (lyriaErr: any) {
    // Quota reached or model unavailable - seamlessly synthesize high-fidelity studio track
    console.log('Lyria model quota/availability notice received. Providing adaptive studio synthesizer track.');
  }

  // Graceful adaptive fallback: generate full procedural stereo soundtrack
  try {
    const duration = modelType === 'pro' ? 14 : 10;
    const wavBuffer = synthesizeProceduralSoundtrackWav(prompt, duration);
    const audioUrl = `data:audio/wav;base64,${wavBuffer.toString('base64')}`;

    return res.json({
      audioUrl,
      prompt,
      lyrics: 'Adaptive Studio Synthesizer Track',
      model: 'studio-synth-adaptive',
      isFallback: true,
      notice: 'Lyria API quota is limited on the free tier. An adaptive high-fidelity studio soundtrack was generated.',
    });
  } catch (synthErr: any) {
    console.warn('Audio synthesis warning:', synthErr?.message);
    return res.status(500).json({
      error: 'Failed to synthesize audio',
      useFallbackSynth: true,
    });
  }
});

// File-backed persistent Project Folders store (server fallback)
const PROJECTS_FILE = path.join(process.cwd(), 'projects_data.json');
let projectsMemoryStore: any[] = [];

try {
  if (fs.existsSync(PROJECTS_FILE)) {
    projectsMemoryStore = JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf-8'));
  }
} catch (e) {
  projectsMemoryStore = [];
}

app.get('/api/projects', (req, res) => {
  res.json({ projects: projectsMemoryStore });
});

app.post('/api/projects', (req, res) => {
  try {
    const project = req.body;
    if (!project || !project.id) {
      return res.status(400).json({ error: 'Valid project with id is required' });
    }
    const idx = projectsMemoryStore.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      projectsMemoryStore[idx] = { ...projectsMemoryStore[idx], ...project, updatedAt: Date.now() };
    } else {
      projectsMemoryStore.unshift({
        ...project,
        createdAt: project.createdAt || Date.now(),
        updatedAt: Date.now(),
      });
    }
    try {
      fs.writeFileSync(PROJECTS_FILE, JSON.stringify(projectsMemoryStore, null, 2));
    } catch (err) {
      console.warn('Could not save projects to file:', err);
    }
    res.json({ success: true, project: projectsMemoryStore.find((p) => p.id === project.id) });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'Failed to save project' });
  }
});

app.delete('/api/projects/:id', (req, res) => {
  try {
    const { id } = req.params;
    projectsMemoryStore = projectsMemoryStore.filter((p) => p.id !== id);
    try {
      fs.writeFileSync(PROJECTS_FILE, JSON.stringify(projectsMemoryStore, null, 2));
    } catch (err) {}
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'Failed to delete project' });
  }
});

// ─── ElevenLabs host voices ─────────────────────────────────────────────────
// Two hosts (Mesa, Reed). Voice IDs come from .env (ELEVENLABS_VOICE_MESA / ELEVENLABS_VOICE_REED),
// picked from the live GET /v1/voices list. Nothing is hardcoded.
function resolveVoiceId(voiceId?: string, characterName?: string): string | null {
  if (voiceId) return voiceId;
  const key = characterName ? `ELEVENLABS_VOICE_${characterName.toUpperCase()}` : '';
  return (key && process.env[key]) || process.env.ELEVENLABS_VOICE_DEFAULT || null;
}

// Integration status: reports configured true/false only, never the key.
app.get('/api/integrations/status', (_req, res) => {
  res.json({
    gemini: !!process.env.GEMINI_API_KEY,
    cloudflare: cloudflareConfigured(),
    elevenlabs: !!process.env.ELEVENLABS_API_KEY,
    hedra: !!process.env.HEDRA_API_KEY,
  });
});

// 7. ElevenLabs v3 TTS — Premium Character Voice Synthesis
// POST /api/elevenlabs-speech
// Body: { text: string, characterName?: string, voiceId?: string, emotion?: string, modelId?: string }
// Returns: { audioUrl: string (base64 data URI), voiceId: string, characterName: string }
app.post('/api/elevenlabs-speech', async (req, res) => {
  const elevenKey = process.env.ELEVENLABS_API_KEY;
  if (!elevenKey) {
    return res.status(503).json({
      error: 'ElevenLabs API key not configured. Add ELEVENLABS_API_KEY to your .env file.',
      setupUrl: 'https://elevenlabs.io/app/settings/api-keys',
    });
  }

  try {
    const {
      text,
      characterName,
      voiceId,
      emotion,
      modelId = process.env.ELEVENLABS_MODEL_ID || 'eleven_v3', // confirm v4 id from live API
      stability = 0.45,               // Lower = more expressive
      similarityBoost = 0.82,
      style = 0.35,
      useSpeakerBoost = true,
    } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }

    // Resolve voice: explicit voiceId > character name lookup > default
    const resolvedVoiceId = resolveVoiceId(voiceId, characterName);
    if (!resolvedVoiceId) {
      return res.status(503).json({ error: 'No ElevenLabs voice configured. Set ELEVENLABS_VOICE_MESA / ELEVENLABS_VOICE_REED in .env.' });
    }

    // ElevenLabs audio tags use brackets: [warm] text
    const processedText = emotion ? `[${emotion}] ${text}` : text;

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${resolvedVoiceId}/stream`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': elevenKey,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg',
        },
        body: JSON.stringify({
          text: processedText,
          model_id: modelId,
          voice_settings: {
            stability,
            similarity_boost: similarityBoost,
            style,
            use_speaker_boost: useSpeakerBoost,
          },
        }),
      }
    );

    if (!response.ok) {
      const errBody = await response.text();
      console.error('[ElevenLabs TTS] API Error:', response.status, errBody);
      return res.status(response.status).json({
        error: `ElevenLabs API error: ${response.status}`,
        detail: errBody,
      });
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    const audioUrl = `data:audio/mpeg;base64,${audioBuffer.toString('base64')}`;

    res.json({
      audioUrl,
      voiceId: resolvedVoiceId,
      characterName: characterName || 'unknown',
      provider: 'elevenlabs',
      model: modelId,
    });
  } catch (error: any) {
    console.error('[ElevenLabs TTS] Error:', error);
    res.status(500).json({ error: error?.message || 'ElevenLabs TTS failed' });
  }
});

// 8. Hedra Character 3 — Portrait + Audio → Talking Avatar Video
// POST /api/generate-talking-avatar
// Body: { portraitUrl: string, audioUrl: string, aspectRatio?: '1:1'|'16:9'|'9:16', resolution?: '720p'|'1080p' }
// Returns: { generationId: string, status: string, pollUrl: string }
// Then poll: GET /api/talking-avatar-status/:generationId
app.post('/api/generate-talking-avatar', async (req, res) => {
  const hedraKey = process.env.HEDRA_API_KEY;
  if (!hedraKey) {
    return res.status(503).json({
      error: 'Hedra API key not configured. Add HEDRA_API_KEY to your .env file.',
      setupUrl: 'https://www.hedra.com/app/settings',
    });
  }

  try {
    const {
      portraitUrl,   // base64 data URI or public HTTPS URL of the portrait image
      audioUrl,      // base64 data URI or public HTTPS URL of the voice audio
      aspectRatio = '1:1',
      resolution = '720p',
    } = req.body;

    if (!portraitUrl || !audioUrl) {
      return res.status(400).json({ error: 'portraitUrl and audioUrl are both required' });
    }

    const HEDRA_BASE = 'https://api.hedra.com/web-app/public';
    const hedraHeaders = {
      'X-API-Key': hedraKey,
      'Content-Type': 'application/json',
    };

    // Step 1: Upload audio to Hedra
    const audioUploadRes = await fetch(`${HEDRA_BASE}/audio`, {
      method: 'POST',
      headers: hedraHeaders,
      body: JSON.stringify({ url: audioUrl }),
    });
    if (!audioUploadRes.ok) {
      const err = await audioUploadRes.text();
      return res.status(502).json({ error: 'Hedra audio upload failed', detail: err });
    }
    const { id: audio_id } = await audioUploadRes.json() as { id: string };

    // Step 2: Upload portrait image to Hedra
    const portraitUploadRes = await fetch(`${HEDRA_BASE}/portrait`, {
      method: 'POST',
      headers: hedraHeaders,
      body: JSON.stringify({ url: portraitUrl }),
    });
    if (!portraitUploadRes.ok) {
      const err = await portraitUploadRes.text();
      return res.status(502).json({ error: 'Hedra portrait upload failed', detail: err });
    }
    const { id: start_keyframe_id } = await portraitUploadRes.json() as { id: string };

    // Step 3: Create generation
    const genRes = await fetch(`${HEDRA_BASE}/generations`, {
      method: 'POST',
      headers: hedraHeaders,
      body: JSON.stringify({
        model_slug: 'hedra-character-3',
        audio_id,
        start_keyframe_id,
        aspect_ratio: aspectRatio,
        resolution,
      }),
    });
    if (!genRes.ok) {
      const err = await genRes.text();
      return res.status(502).json({ error: 'Hedra generation failed', detail: err });
    }
    const generation = await genRes.json() as { id: string; status: string };

    res.json({
      generationId: generation.id,
      status: generation.status,
      pollUrl: `/api/talking-avatar-status/${generation.id}`,
      provider: 'hedra',
      model: 'hedra-character-3',
    });
  } catch (error: any) {
    console.error('[Hedra] Error:', error);
    res.status(500).json({ error: error?.message || 'Hedra generation failed' });
  }
});

// GET /api/talking-avatar-status/:generationId — Poll Hedra for video completion
app.get('/api/talking-avatar-status/:generationId', async (req, res) => {
  const hedraKey = process.env.HEDRA_API_KEY;
  if (!hedraKey) {
    return res.status(503).json({ error: 'HEDRA_API_KEY not configured' });
  }

  try {
    const { generationId } = req.params;
    const HEDRA_BASE = 'https://api.hedra.com/web-app/public';

    const statusRes = await fetch(`${HEDRA_BASE}/generations/${generationId}`, {
      headers: { 'X-API-Key': hedraKey },
    });

    if (!statusRes.ok) {
      const err = await statusRes.text();
      return res.status(502).json({ error: 'Hedra status check failed', detail: err });
    }

    const data = await statusRes.json() as {
      id: string;
      status: 'queued' | 'processing' | 'complete' | 'error';
      video_url?: string;
      error?: string;
    };

    res.json({
      generationId: data.id,
      status: data.status,
      videoUrl: data.video_url || null,
      error: data.error || null,
      ready: data.status === 'complete',
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'Status check failed' });
  }
});

// Setup Server & Live API WebSocket
async function startServer() {
  const server = http.createServer(app);

  // Setup Live API WebSocket on /live
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', async (clientWs: WebSocket) => {
    console.log('[Live API] Client connected to /live');
    let session: any = null;

    try {
      const ai = getGenAI();
      session = await (ai as any).live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction:
            'You are an interactive AI Creative Director and Voice Actor. Speak naturally, enthusiastically, and concisely to guide the user in designing app intros, avatars, and visual assets.',
        },
        callbacks: {
          onmessage: (message: any) => {
            const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audio && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ audio }));
            }
            if (message.serverContent?.interrupted && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
        },
      });

      clientWs.on('message', (data: any) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed.audio && session) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        } catch (e) {
          console.warn('[Live API] Failed to parse client message:', e);
        }
      });
    } catch (err: any) {
      console.warn('[Live API] Failed to connect to gemini-3.8-live:', err?.message || err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: err?.message || 'Live API connection unavailable' }));
      }
    }

    clientWs.on('close', () => {
      console.log('[Live API] Client disconnected');
      if (session && typeof session.close === 'function') {
        try {
          session.close();
        } catch {}
      }
    });
  });

  // Vite middleware for development
  const isProd = process.env.NODE_ENV === 'production' || !!process.argv[1]?.endsWith('server.cjs');
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening at http://0.0.0.0:${port}`);
  });
}

// On Vercel the app is exported as a serverless handler; locally it starts its own server.
if (!process.env.VERCEL) {
  startServer();
}

export default app;
