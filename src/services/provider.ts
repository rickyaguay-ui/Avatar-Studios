import type { AppMode, FormatExample, FormatId, HostId, IntegrationId, Result } from '../types';
import { demoProvider } from './demoProvider';
import { liveProvider } from './liveProvider';

export interface PortraitRequest {
  hairstyle: string; clothing: string; bodyType: string; framing: string; artStyle: string; host: HostId;
  prompt?: string;   // Live mode: the fully assembled prompt (overrides the fields above)
}
export interface ImageResult { imageUrl: string; model?: string; width?: number; height?: number; seedHonored?: boolean }
export interface GenerateImageRequest { kind: 'portrait' | 'scene'; prompt: string; seed: number; width: number; height: number }
/** `image` is the reference. `images` (up to 4, image 1 first) is used instead when present, e.g. an anchor photo. */
export interface EditImageRequest { prompt: string; image: string; images?: string[]; seed: number; width: number; height: number }
export interface OutlineRequest { topic: string; audience: string; tone: string; count: number }
export interface OutlineResult { slides: { caption: string; narration: string; scene: string }[]; model?: string; source: 'ai' }
export interface SpeakRequest { format: FormatId; host: HostId; text: string; voiceId?: string }
export interface VideoRequest { prompt: string; imageUrl?: string; aspectRatio?: '16:9' | '9:16'; resolution?: '360p' | '720p' | '1080p' }
export interface VideoResult { videoUrl: string; model?: string; aspectRatio?: string; resolution?: string }
export type IntegrationStatus = Record<IntegrationId, boolean>;

/** Every screen talks to this interface and never to fetch directly. */
export interface Provider {
  mode: AppMode;
  getExample(format: FormatId): FormatExample;
  getIntegrationStatus(): Promise<Result<IntegrationStatus>>;
  generatePortrait(req: PortraitRequest): Promise<Result<{ imageUrl: string }>>;
  /** Live mode only: an AI backdrop/scene from a prompt. Demo has none. */
  generateBackdrop?(prompt: string): Promise<Result<{ imageUrl: string }>>;
  /** Live mode only: a seeded image from the structured prompt (portrait or scene). */
  generateImage?(req: GenerateImageRequest): Promise<Result<ImageResult>>;
  /** Live mode only: true image editing from an instruction (reference image in, edited image out). */
  editImage?(req: EditImageRequest): Promise<Result<ImageResult>>;
  /** Live mode only: a slideshow outline written by a text model (caption, narration and scene per slide). */
  writeOutline?(req: OutlineRequest): Promise<Result<OutlineResult>>;
  /** Live mode only: animate a prompt or still image into an AI video clip (Gemini Omni Flash). */
  generateVideo?(req: VideoRequest): Promise<Result<VideoResult>>;
  /** Returns an audio URL for the narration. Demo: the committed clip. Live: ElevenLabs via the server. */
  speak(req: SpeakRequest): Promise<Result<{ audioUrl: string }>>;
}

// Replaced at build time by vite.config.ts: the hosted demo is fixed to 'demo'.
declare const __APP_MODE__: AppMode;
export const APP_MODE: AppMode = typeof __APP_MODE__ !== 'undefined' ? __APP_MODE__ : 'live';

export const provider: Provider = APP_MODE === 'demo' ? demoProvider : liveProvider;
