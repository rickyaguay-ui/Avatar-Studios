// Anchor photo: one uploaded picture that every generation can be anchored to (it goes to the image model as "image 1").
// Everything happens in the browser first: the photo is checked, shrunk and re-encoded as JPEG, which also drops camera
// data such as location. Nothing is stored; it lives in this page's memory until it is removed or the page closes.

export const ANCHOR_MAX_PX = 1024;               // longest side after shrinking (keeps the request small: Vercel allows 4.5 MB)
export const ANCHOR_MAX_FILE_BYTES = 25 * 1024 * 1024;
export const ANCHOR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Returns an error message for a file that cannot be used, or null. */
export function validateAnchorFile(f: { type: string; size: number }): string | null {
  if (!ANCHOR_TYPES.includes(f.type)) return 'Use a JPEG, PNG or WebP photo. (iPhone HEIC photos are not supported by browsers: choose "Most Compatible" in Camera settings, or screenshot the photo.)';
  if (f.size > ANCHOR_MAX_FILE_BYTES) return 'That photo is larger than 25 MB. Pick a smaller one.';
  if (f.size < 1024) return 'That file looks empty.';
  return null;
}

/** Scale (w, h) down so the longest side is at most `max`; never scales up. */
export function fitWithin(w: number, h: number, max = ANCHOR_MAX_PX): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (!longest || longest <= max) return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
  const k = max / longest;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** Browser only: file -> shrunk JPEG data URL (EXIF orientation applied, metadata removed). */
export async function fileToAnchor(file: File): Promise<string> {
  const problem = validateAnchorFile(file);
  if (problem) throw new Error(problem);
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This browser could not read that photo. Try a JPEG or PNG.');
  }
  try {
    const { width, height } = fitWithin(bmp.width, bmp.height);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height); // transparent PNGs become white, not black
    ctx.drawImage(bmp, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    bmp.close();
  }
}

/** Approximate size in KB of a data URL's payload. */
export const dataUrlKb = (u: string): number => Math.round((u.length * 3) / 4 / 1024);
