// Slideshow builder: data model and the pure logic around it (no browser, no network), so it can be tested.
// A deck is an ordered list of slides. Each slide has an on-screen caption, a narration line, a scene description for
// the picture, and a timing. One locked style (and optionally one anchor photo) keeps every picture in the same look.
import { PERSON_KEEP, cleanNote, type Ref } from './anchors';
import { FINAL_SLIDES } from './finalDeck';
import { PERSONAL_STARTERS } from './personal';
import type { Fields } from './promptRecord';

export interface Slide {
  id: string;
  caption: string;           // on-screen text, shown as a band on the picture
  narration: string;         // spoken by the narrator voice; also the speaker notes in the .pptx
  scene: string;             // what the picture shows, in plain words
  fields: Partial<Fields> | null; // the picture as fill-in-the-blanks (with {me}, {professor}, {place} names); when set, it is what gets generated
  image: string | null;      // generated picture (data URL), 16:9
  seed: number;
  durationMs: number;        // how long the slide stays up (longer if the narration is longer)
  audio: string | null;      // narration clip (data URL)
  audioMs: number | null;
}

export interface Deck {
  style: string;             // locked style text, added to every slide's prompt
  seed: number;              // deck seed; each slide's seed is derived from it
  withPerson: boolean;       // put the anchor-photo person in every slide
}

export const MAX_SLIDES = 12;
export const MIN_SLIDE_MS = 2000;
export const MAX_SLIDE_MS = 20000;
export const LIMITS = { caption: 60, narration: 240, scene: 240 } as const;

export const STYLE_CHOICES: { label: string; text: string }[] = [
  { label: 'Stained-glass mosaic', text: 'stained-glass mosaic art, glowing gold, green and blue tiles' },
  { label: 'Photorealistic', text: 'photorealistic photograph, natural light' },
  { label: 'Cinematic', text: 'cinematic film still, dramatic lighting, soft film grain' },
  { label: 'Soft illustration', text: 'soft digital illustration, warm colors' },
  { label: 'Watercolor', text: 'watercolor painting, soft edges' },
  { label: 'Comic book', text: 'comic book illustration, bold ink lines' },
];

export const DEFAULT_DECK: Deck = { style: STYLE_CHOICES[0].text, seed: 1, withPerson: true };

let counter = 0;
export const newSlideId = (): string => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

const clip = (v: string, n: number) => v.replace(/\s+/g, ' ').trim().slice(0, n);

/** Roughly how long a spoken line takes: ~380 ms a word plus a beat, kept between 3.5 and 12 seconds. */
export function defaultDurationMs(narration: string): number {
  const words = narration.trim() ? narration.trim().split(/\s+/).length : 0;
  if (!words) return 4000;
  return Math.min(12000, Math.max(3500, Math.round(words * 380 + 800)));
}

export function newSlide(p: Partial<Pick<Slide, 'caption' | 'narration' | 'scene' | 'seed' | 'fields'>> = {}): Slide {
  const narration = clip(p.narration ?? '', LIMITS.narration);
  return {
    id: newSlideId(), caption: clip(p.caption ?? '', LIMITS.caption), narration, scene: clip(p.scene ?? '', LIMITS.scene), fields: p.fields ?? null,
    image: null, seed: p.seed ?? 0, durationMs: defaultDurationMs(narration), audio: null, audioMs: null,
  };
}

export const slideSeed = (deck: Deck, index: number): number => (Math.abs(Math.trunc(deck.seed)) + index * 7919) % 2147483647;

export const hasPerson = (deck: Deck, anchor: string | null | undefined): boolean => !!anchor && deck.withPerson;

export function updateSlide(slides: Slide[], id: string, patch: Partial<Slide>): Slide[] {
  return slides.map((s) => (s.id === id ? { ...s, ...patch } : s));
}
export function moveSlide(slides: Slide[], index: number, dir: -1 | 1): Slide[] {
  const j = index + dir;
  if (index < 0 || index >= slides.length || j < 0 || j >= slides.length) return slides;
  const out = slides.slice();
  [out[index], out[j]] = [out[j], out[index]];
  return out;
}
export function removeSlide(slides: Slide[], id: string): Slide[] { return slides.filter((s) => s.id !== id); }
export function addSlide(slides: Slide[], slide: Slide = newSlide()): Slide[] { return slides.length >= MAX_SLIDES ? slides : [...slides, slide]; }

/** On-screen time: the set duration, or the narration clip plus a short pause, whichever is longer. */
export function slideTimeMs(s: Pick<Slide, 'durationMs' | 'audioMs'>, narrationOn = true): number {
  const audio = narrationOn && s.audioMs ? s.audioMs + 400 : 0;
  return Math.min(MAX_SLIDE_MS * 2, Math.max(MIN_SLIDE_MS, s.durationMs, audio));
}

const WANTS_TEXT = /\breads\b|"[^"]+"/i;

/** The picture prompt for one slide: locked style first, then the scene. With an anchor photo, image 1 is the person. */
export function slidePrompt(deck: Deck, slide: Pick<Slide, 'scene'>, person: Pick<Ref, 'role' | 'note'> | boolean | null): string {
  const scene = slide.scene.trim().replace(/[.\s]+$/, '');
  const text = WANTS_TEXT.test(scene) ? 'No logos.' : 'No text, no logos.';
  if (person) {
    const p: Pick<Ref, 'role' | 'note'> = person === true ? { role: 'me' } : person;
    const keep = PERSON_KEEP[p.role === 'professor' || p.role === 'extra' ? p.role : 'me'];
    const note = p.note ? ` Details: ${cleanNote(p.note)}.` : '';
    return `Image 1 shows the real person this picture is about: ${keep}, so the new picture looks like them.${note} ` +
      `${deck.style}, medium shot: ${scene}, with the person from image 1 in the scene. ${text}`;
  }
  return `${deck.style}, wide shot: ${scene}. ${text}`;
}

/* ---------------- starter decks and the no-AI outline ---------------- */

export interface OutlineItem { caption: string; narration: string; scene: string; fields?: Partial<Fields> }
export interface StarterDeck { id: string; name: string; blurb: string; style: string; items: OutlineItem[] }

export const STARTER_DECKS: StarterDeck[] = [
  {
    id: 'final-presentation', name: 'Final presentation (9 slides)', blurb: 'Follows the AIML 1003 final talk: opening, problem and prototype, learning process, future. The professor goes from photorealistic to avatar, one step per slide. Uses your anchor photos.', style: STYLE_CHOICES[0].text,
    items: FINAL_SLIDES.map((p) => ({ caption: p.caption, narration: p.narration, scene: p.sentence, fields: p.fields })),
  },
  {
    id: 'my-presentation', name: 'My presentation', blurb: 'Professor, me, Rose State and the project: one generation each, each with its own narration. Uses your anchor photos.', style: STYLE_CHOICES[0].text,
    items: PERSONAL_STARTERS.map((p) => ({ caption: p.caption, narration: p.narration, scene: p.sentence, fields: p.fields })),
  },
  {
    id: 'finals-story', name: 'Finals day story', blurb: 'Student life: from a late-night deadline to presenting in class.', style: STYLE_CHOICES[0].text,
    items: [
      { caption: 'It started with a deadline', narration: 'Finals week. One big idea, and one AI class to prove it.', scene: 'a student at a desk at 2 a.m. with a laptop, coffee and notebooks, dark windows, warm desk lamp' },
      { caption: 'The idea', narration: 'I wanted anyone to be able to make a talking avatar, with no design skills.', scene: 'a student sketching ideas on a whiteboard in a bright classroom' },
      { caption: 'Building it', narration: 'So I built Avatar Studios. Pick a format, design an avatar, and give it a voice.', scene: 'a student at a laptop with glowing screens showing colorful avatars' },
      { caption: 'AI at work', narration: 'Behind the scenes, a prompt becomes a portrait, and a script becomes a voice.', scene: 'streams of glowing light flowing from a laptop into a portrait frame in a dark room' },
      { caption: 'Walking in', narration: 'And today, it goes live in front of the class.', scene: 'a student with a backpack walking confidently into a college classroom, golden light through the door' },
      { caption: 'Thank you', narration: 'Thank you, Professor. Now let me show you.', scene: 'a student presenting at a whiteboard in front of a classroom, warm light' },
    ],
  },
  {
    id: 'how-it-works', name: 'How Avatar Studios works', blurb: 'The AI behind the app, one idea per slide.', style: STYLE_CHOICES[2].text,
    items: [
      { caption: 'One sentence in', narration: 'You describe what you want in plain words.', scene: 'a glowing text cursor floating above a laptop in a dark futuristic lab' },
      { caption: 'Prompt to portrait', narration: 'A structured prompt becomes a portrait, and every field stays editable.', scene: 'a portrait taking shape from drifting colored light particles' },
      { caption: 'Edit, do not redo', narration: 'Change one detail and the model edits the picture, keeping the rest.', scene: 'two hands adjusting a glowing picture frame floating in the air' },
      { caption: 'Give it a voice', narration: 'A script becomes natural speech from an ElevenLabs voice.', scene: 'gold and blue sound waves rising from a studio microphone' },
      { caption: 'Make it a slideshow', narration: 'Chain scenes together into a story, with narration on every slide.', scene: 'a row of glowing picture frames forming a timeline in a dark studio' },
      { caption: 'Share it', narration: 'Download it, present it, or send it to a friend.', scene: 'a phone and a laptop both showing the same glowing slideshow' },
    ],
  },
];

const shorten = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** A fixed outline for any topic, used when the AI outline writer is unavailable. Evenly spaced beats, first and last kept. */
export function templateOutline(topic: string, count: number): OutlineItem[] {
  const t = clip(topic, 120) || 'my project';
  const beats: OutlineItem[] = [
    { caption: shorten(t, LIMITS.caption), narration: `Let me tell you about ${t}.`, scene: `a student at a desk thinking about ${t}, warm light` },
    { caption: 'Why it matters', narration: `Here is why ${t} matters.`, scene: 'a bright classroom of people listening with curious faces' },
    { caption: 'The idea', narration: 'The idea is simple.', scene: 'a glowing lightbulb above an open notebook on a desk' },
    { caption: 'How it works', narration: 'Here is how it works, step by step.', scene: 'a clean whiteboard with simple diagrams and a marker, bright room' },
    { caption: 'See it in action', narration: 'And here it is in action.', scene: 'a student demonstrating a project on a laptop to a small group' },
    { caption: 'What I learned', narration: 'The biggest thing I learned along the way.', scene: 'a student looking out a window at sunrise with a notebook' },
    { caption: 'Thank you', narration: 'Thank you for listening.', scene: 'a student smiling in front of a classroom, warm light' },
  ];
  const n = Math.min(Math.max(Math.round(count) || 6, 3), beats.length);
  const picks = Array.from({ length: n }, (_, i) => beats[Math.round((i * (beats.length - 1)) / (n - 1))]);
  return picks.map((b) => ({ ...b }));
}

/** Outline items (from a starter, the AI writer or the template) -> slides with seeds and timings. */
export function slidesFromOutline(items: OutlineItem[], deck: Deck): Slide[] {
  return items.slice(0, MAX_SLIDES).map((it, i) => newSlide({ ...it, seed: slideSeed(deck, i) }));
}

/** Keeps each slide's seed in step with its position when slides are reordered, without touching ones already generated. */
export const hasAnyContent = (slides: Slide[]): boolean => slides.some((s) => s.image || s.caption.trim() || s.scene.trim() || s.narration.trim());

/** Runs jobs one after another (the image and voice services are called one at a time). Stops early when `shouldStop()` is true. */
export async function runSequential<T>(items: T[], worker: (item: T, index: number) => Promise<void>, shouldStop: () => boolean = () => false): Promise<number> {
  let done = 0;
  for (let i = 0; i < items.length; i++) {
    if (shouldStop()) break;
    await worker(items[i], i);
    done++;
  }
  return done;
}
