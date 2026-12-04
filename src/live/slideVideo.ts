// Slideshow -> video file, recorded in the browser: the slides are drawn on a canvas (cover-fit, a slow zoom, fades, a caption
// band) while the narration clips play into an audio stream, and MediaRecorder writes the result. It runs in real time, so the
// tab must stay open while it records. MP4 is used where the browser can write it, otherwise WebM.

export interface VideoSlide { image: string; caption: string; durationMs: number; audio: string | null }
export interface VideoResult { blob: Blob; mime: string; ext: 'mp4' | 'webm' }

export const FADE_MS = 500;
export const VIDEO_W = 1280;
export const VIDEO_H = 720;

const CANDIDATES: { mime: string; ext: 'mp4' | 'webm' }[] = [
  { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
  { mime: 'video/mp4', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
];

/** First container/codec the browser says it can record, MP4 preferred. */
export function pickVideoMime(isSupported: (mime: string) => boolean): { mime: string; ext: 'mp4' | 'webm' } | null {
  return CANDIDATES.find((c) => { try { return isSupported(c.mime); } catch { return false; } }) ?? null;
}

/** Start time of each slide and the total length, in ms. */
export function timeline(durations: number[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let t = 0;
  for (const d of durations) { starts.push(t); t += d; }
  return { starts, total: t };
}

/** Which slide is on screen at time `t`, how far through it (0..1), and how visible it is (a fade-in over the first FADE_MS). */
export function frameAt(starts: number[], durations: number[], t: number): { index: number; progress: number; alpha: number; prevAlpha: number } {
  let index = 0;
  for (let i = 0; i < starts.length; i++) if (t >= starts[i]) index = i;
  const local = Math.max(0, t - starts[index]);
  const progress = Math.min(1, durations[index] ? local / durations[index] : 1);
  const fade = index === 0 ? 1 : Math.min(1, local / FADE_MS);
  return { index, progress, alpha: fade, prevAlpha: 1 - fade };
}

/** Breaks text into lines that fit `maxWidth` (measure gives a string's width). Words longer than a line are kept whole. */
export function wrapLines(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && measure(next) > maxWidth) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('A slide picture could not be loaded'));
    im.src = src;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, progress: number, alpha: number) {
  if (alpha <= 0) return;
  const scale = Math.max(VIDEO_W / img.width, VIDEO_H / img.height) * (1 + 0.06 * progress); // slow zoom in
  const w = img.width * scale, h = img.height * scale;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, (VIDEO_W - w) / 2, (VIDEO_H - h) / 2, w, h);
  ctx.globalAlpha = 1;
}

function drawCaption(ctx: CanvasRenderingContext2D, caption: string, alpha: number) {
  if (!caption.trim() || alpha <= 0) return;
  ctx.font = 'bold 36px Arial, Helvetica, sans-serif';
  const lines = wrapLines((s) => ctx.measureText(s).width, caption, VIDEO_W - 200).slice(0, 3);
  const lh = 46, padY = 18, bandH = lines.length * lh + padY * 2;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, VIDEO_H - bandH - 24, VIDEO_W, bandH);
  ctx.fillStyle = '#f5d78a';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, VIDEO_W / 2, VIDEO_H - bandH - 24 + padY + lh / 2 + i * lh));
  ctx.globalAlpha = 1;
}

export interface RecordOptions {
  onProgress?: (elapsedMs: number, totalMs: number) => void;
  shouldStop?: () => boolean;
}

/** Records the slideshow. Throws a plain-language Error if the browser cannot record video. */
export async function recordSlideshow(slides: VideoSlide[], opts: RecordOptions = {}): Promise<VideoResult> {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('This browser cannot record video. Use Chrome, Edge or Safari, or download the .pptx instead.');
  }
  const choice = pickVideoMime((m) => MediaRecorder.isTypeSupported(m));
  if (!choice) throw new Error('This browser cannot save video files. Download the .pptx instead.');
  if (!slides.length) throw new Error('There are no slides with pictures yet.');

  const images = await Promise.all(slides.map((s) => loadImage(s.image)));
  const durations = slides.map((s) => s.durationMs);
  const { starts, total } = timeline(durations);

  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_W; canvas.height = VIDEO_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser');
  const stream = canvas.captureStream(30);

  // Narration: each clip is decoded and started at its slide's start time, into a stream that is recorded with the picture.
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const buffers: (AudioBuffer | null)[] = slides.map(() => null);
  if (slides.some((s) => s.audio) && typeof AudioContext !== 'undefined') {
    audioCtx = new AudioContext();
    await audioCtx.resume().catch(() => undefined);
    audioDest = audioCtx.createMediaStreamDestination();
    audioDest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    await Promise.all(slides.map(async (s, i) => {
      if (!s.audio) return;
      try { buffers[i] = await audioCtx!.decodeAudioData(await (await fetch(s.audio)).arrayBuffer()); } catch { buffers[i] = null; }
    }));
  }

  const recorder = new MediaRecorder(stream, { mimeType: choice.mime, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });

  const render = (t: number) => {
    const f = frameAt(starts, durations, t);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    if (f.index > 0 && f.prevAlpha > 0) drawCover(ctx, images[f.index - 1], 1, 1);   // the previous slide stays under the fade
    drawCover(ctx, images[f.index], f.progress, f.alpha);
    drawCaption(ctx, slides[f.index].caption, f.alpha);
    return f.index;
  };

  recorder.start(250);
  const began = performance.now();
  let started = -1;
  await new Promise<void>((resolve) => {
    const tick = window.setInterval(() => {
      const t = performance.now() - began;
      const idx = render(Math.min(t, total));
      if (idx !== started) {
        started = idx;
        const buf = buffers[idx];
        if (audioCtx && audioDest && buf) { const src = audioCtx.createBufferSource(); src.buffer = buf; src.connect(audioDest); src.start(); }
      }
      opts.onProgress?.(Math.min(t, total), total);
      if (t >= total + 300 || opts.shouldStop?.()) { window.clearInterval(tick); resolve(); }
    }, 1000 / 30);
  });
  recorder.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  await audioCtx?.close().catch(() => undefined);
  return { blob: new Blob(chunks, { type: choice.mime.split(';')[0] }), mime: choice.mime.split(';')[0], ext: choice.ext };
}
