// "My presentation" slideshows: one click turns an anchor photo into a deck that runs from a real photograph to a fantasy avatar.
// Slide 1 is the concept "you, beside the glowing twin the app builds from one photo", set at Rose State. Slides 2-8 move that
// twin through seven worlds. Every picture is ONE generation from a fixed fill-in-the-blanks template (who, doing what, where,
// light, look, camera, mood). The professor deck and the "me" deck use the same templates and the same seeds; only the anchor
// photo changes. The app owns the prompt, so the same photo and the same blanks give the same prompt every time.
import { applyNames, refRule, rolesIn, type AnchorRole, type Anchors, type Names, type Notes } from './anchors';
import type { Crop, ImageApi } from './imageActions';
import { newSeed, type Fields } from './promptRecord';
import { generateSlideImage, planSlide } from './slideActions';
import { newSlide, slideSeed, type Deck, type Slide } from './slides';
import { BLANK_DEFS } from './templates';

export type ShowcaseId = 'professor' | 'me';
export const SHOWCASE_IDS: ShowcaseId[] = ['professor', 'me'];

/** One fixed seed base for both decks (the presentation date, 12/09), so a given slide has the same seed in both. */
export const SHOWCASE_DECK: Deck = { style: 'photorealistic photograph, natural light', seed: 1209, withPerson: false };

export interface ShowcaseDef {
  id: ShowcaseId;
  role: AnchorRole;     // the person photo this deck needs
  token: string;        // the blank name that photo fills
  who: string;          // how plain-words descriptions refer to that person
  short: string;        // button label
  title: string;
  option: string;       // pick-list label
  blurb: string;
}

export const SHOWCASE: Record<ShowcaseId, ShowcaseDef> = {
  professor: {
    id: 'professor', role: 'professor', token: '{professor}', who: 'the professor', short: 'Professor',
    title: 'My professor: photo to fantasy', option: 'Slideshow: my professor, photo to fantasy',
    blurb: 'One photo of your professor in, eight pictures out: him beside his glowing twin at Rose State, then the twin in seven worlds, ending in fantasy.',
  },
  me: {
    id: 'me', role: 'me', token: '{me}', who: 'me', short: 'Me',
    title: 'Me: photo to fantasy', option: 'Slideshow: me, photo to fantasy',
    blurb: 'One photo of you in, eight pictures out: you beside your glowing twin at Rose State, then the twin in seven worlds, ending in fantasy.',
  },
};

interface Step {
  key: string;
  caption: string;
  scene: string;                              // the picture in plain words; {who} is the person
  fields: (w: string) => Partial<Fields>;     // the blanks; `w` is the anchor name ({professor} or {me}); {place} is the Rose State photo
  say: Record<ShowcaseId, string>;            // what to say while it plays (also the narration if you turn it on)
}

const STEPS: Step[] = [
  {
    key: 'twin', caption: 'The anchor and its glowing twin',
    scene: '{who} walking across the Rose State campus beside a glowing holographic twin, both holding a coffee.',
    fields: (w) => ({
      subject: `${w} on the left, and a glowing translucent cyan hologram of the same person on the right`,
      action: 'walking side by side down a campus path, both holding a coffee cup, the hologram leaving a glowing grid on the ground',
      setting: 'a sunny college courtyard in front of {place}, with glowing atom and math diagrams floating in the sky',
      lighting: 'warm golden-hour sunlight with a cyan glow from the hologram', style: 'photorealistic photograph with a glowing holographic effect',
      camera: 'medium wide shot, both figures from the knees up', mood: 'inspiring',
    }),
    say: {
      professor: 'This is the anchor: one real photo of {profName}. Beside him is the glowing twin the app builds from it. Everything after this is that twin changing worlds.',
      me: 'This is the anchor: me, {myName}. Beside me is the glowing twin the app builds from one photo. Everything after this is that twin changing worlds.',
    },
  },
  {
    key: 'astronaut', caption: 'Astronaut',
    scene: '{who} as an astronaut inside a space station, Earth glowing in the window.',
    fields: (w) => ({
      subject: w, action: 'wearing a white spacesuit with the helmet off, looking at the camera with a calm expression', setting: 'a space station with planet Earth glowing in a round window',
      lighting: 'soft blue light reflected from Earth', style: 'cinematic photorealistic render, sharp detail', camera: 'medium close-up', mood: 'wondrous',
    }),
    say: { professor: 'World one: astronaut. Office hours just got a lot further away.', me: 'World one: astronaut. Finals week just got a lot further away.' },
  },
  {
    key: 'inventor', caption: 'Inventor',
    scene: '{who} as a steampunk inventor holding up a holographic blueprint in a workshop of gears.',
    fields: (w) => ({
      subject: w, action: 'wearing leather goggles pushed up on the forehead, holding up a glowing holographic blueprint and looking straight at the camera', setting: 'a brass-and-gears workshop',
      lighting: 'warm amber workshop light with blue holograms', style: 'detailed steampunk digital art', camera: 'medium shot', mood: 'curious',
    }),
    say: { professor: 'World two: inventor. Goggles, gears and holographic blueprints.', me: 'World two: inventor, which is basically what I did all semester.' },
  },
  {
    key: 'scholar', caption: 'Renaissance scholar',
    scene: '{who} as a Renaissance scholar holding an old book in a grand library.',
    fields: (w) => ({
      subject: w, action: "wearing a dark fur-trimmed scholar's robe over a white collar, holding an old book and looking straight at the camera", setting: 'a grand old library with tall shelves, a brass globe and a tall window',
      lighting: 'warm candlelight', style: 'cinematic film still, soft candlelight, shallow depth of field', camera: 'medium close-up', mood: 'wise',
    }),
    say: { professor: 'World three: a Renaissance scholar. Peer review, but with a quill.', me: 'World three: a Renaissance scholar. My study habits, but with a quill.' },
  },
  {
    key: '3d', caption: '3D animated',
    scene: '{who} as a 3D animated movie character giving a thumbs up in a colorful studio.',
    fields: (w) => ({
      subject: w, action: 'giving a thumbs up to the camera', setting: 'a colorful animation studio with glowing monitors',
      lighting: 'bright playful studio light', style: 'semi-realistic 3D character render like a modern video game hero, keeping the exact facial features of the person', camera: 'close-up', mood: 'cheerful',
    }),
    say: { professor: 'World four: animated, thumbs up. Apparently, this is how he grades.', me: 'World four: animated, thumbs up. The grade I am hoping for.' },
  },
  {
    key: 'cyberpunk', caption: 'Cyberpunk',
    scene: '{who} in a rainy neon city at night in a dark jacket with glowing cyan trim.',
    fields: (w) => ({
      subject: w, action: 'wearing a dark jacket with glowing cyan trim, looking at the camera', setting: 'a rainy neon city street at night with glowing holograms',
      lighting: 'pink and cyan neon light', style: 'cyberpunk digital art, high contrast', camera: 'medium shot', mood: 'bold',
    }),
    say: { professor: 'World five: cyberpunk. Neon, rain, and the same face.', me: 'World five: cyberpunk. Same face, different universe.' },
  },
  {
    key: 'stained-glass', caption: 'Stained glass',
    scene: '{who} as a stained-glass portrait made of glowing gold, green and blue tiles.',
    fields: (w) => ({
      subject: w, action: 'looking calmly at the viewer', setting: 'a round stained-glass window with a golden halo', lighting: 'bright colored light glowing through glass',
      style: 'stained-glass mosaic art, the face, hair and clothes of the person made of glowing gold, green and blue glass tiles with black lead lines', camera: 'head and shoulders', mood: 'serene',
    }),
    say: { professor: 'World six: stained glass, the Avatar Studios look. Hundreds of tiles, and he still looks like himself.', me: 'World six: stained glass, the Avatar Studios look.' },
  },
  {
    key: 'fantasy', caption: 'Fantasy',
    scene: '{who} as a fantasy wizard holding a glowing orb in a candlelit library.',
    fields: (w) => ({
      subject: w, action: 'wearing a deep blue hooded wizard robe with gold embroidery and holding a glowing orb of light', setting: 'a candlelit wizard library with floating books',
      lighting: 'golden candlelight and a blue magic glow', style: 'epic fantasy digital painting, glowing magic', camera: 'medium shot', mood: 'triumphant',
    }),
    say: {
      professor: 'World seven: fantasy wizard. One photo, one prompt template, seven worlds. That is Avatar Studios.',
      me: 'World seven: fantasy wizard. One photo, one prompt template, seven worlds.',
    },
  },
];

export const SHOWCASE_SLIDE_COUNT = STEPS.length;

/** The deck's slides, empty of pictures: captions, what to say, the picture in plain words and the blanks, with fixed seeds. */
export function showcaseSlides(id: ShowcaseId, names: Names): Slide[] {
  const def = SHOWCASE[id];
  return STEPS.map((st, i) => newSlide({
    caption: st.caption, narration: applyNames(st.say[id], names), scene: st.scene.replace('{who}', def.who),
    seed: slideSeed(SHOWCASE_DECK, i), fields: st.fields(def.token),
  }));
}

/** Photos a deck uses: the person is required; the Place photo is optional (without it a plain campus is used). */
export function showcaseUses(id: ShowcaseId): { required: AnchorRole[]; optional: AnchorRole[] } {
  const all = new Set<AnchorRole>();
  for (const st of STEPS) for (const r of rolesIn(st.fields(SHOWCASE[id].token))) all.add(r);
  const role = SHOWCASE[id].role;
  return { required: [role], optional: [...all].filter((r) => r !== role) };
}

export type Readiness = { ok: true; hasPlace: boolean } | { ok: false; message: string };

/** Can this deck be generated now? The person photo must be added, and the anchors switched on. */
export function showcaseReady(id: ShowcaseId, anchors: Anchors, on: boolean): Readiness {
  const def = SHOWCASE[id];
  const label = def.role === 'professor' ? 'Professor' : 'Me';
  if (!anchors[def.role]) return { ok: false, message: `Add the ${label} photo in the Anchor photos bar at the top first.` };
  if (!on) return { ok: false, message: 'Tick "Use them in new generations" in the Anchor photos bar first.' };
  return { ok: true, hasPlace: !!anchors.place };
}

export interface ShowcasePrompt { caption: string; prompt: string; rule: string; refs: AnchorRole[]; blanks: { label: string; value: string }[] }

/** What each slide sends: the exact prompt, which anchor photos go in (image 1, image 2), and the resolved blanks. */
export function showcasePrompts(slides: Slide[], anchors: Anchors, on: boolean, notes?: Notes): ShowcasePrompt[] {
  return slides.map((sl) => {
    const plan = planSlide(SHOWCASE_DECK, sl, { anchors, on, notes });
    const rec = plan.record;
    return {
      caption: sl.caption, prompt: plan.prompt, rule: refRule(plan.refs), refs: plan.refs.map((r) => r.role),
      blanks: rec ? BLANK_DEFS.map((b) => ({ label: b.label, value: rec[b.key] })).filter((b) => b.value) : [],
    };
  });
}

const ATTEMPTS = 3; // tries per picture before it is reported as failed

export interface RunProgress { done: number; total: number; label: string }
export type RunResult =
  | { ok: true; slides: Slide[]; made: number; failed: { index: number; caption: string; message: string }[]; stopped: boolean }
  | { ok: false; message: string };

/** Generates the deck one picture at a time (the image service is called one at a time). `onlyMissing` keeps pictures already made. */
export async function runShowcase(p: {
  id: ShowcaseId; slides: Slide[]; anchors: Anchors; on: boolean; names: Names; notes?: Notes; api: ImageApi; crop: Crop; onlyMissing: boolean; fresh?: boolean;
  onSlides: (slides: Slide[]) => void; onStep: (progress: RunProgress) => void; shouldStop: () => boolean;
}): Promise<RunResult> {
  const ready = showcaseReady(p.id, p.anchors, p.on);
  if (!ready.ok) return ready;
  let slides = p.slides.length === SHOWCASE_SLIDE_COUNT ? p.slides : showcaseSlides(p.id, p.names);
  const todo = slides.map((_, i) => i).filter((i) => !p.onlyMissing || !slides[i].image);
  const failed: { index: number; caption: string; message: string }[] = [];
  let done = 0;
  let stopped = false;
  p.onSlides(slides);
  for (const i of todo) {
    if (p.shouldStop()) { stopped = true; break; }
    p.onStep({ done, total: todo.length, label: slides[i].caption });
    let message = '';
    let made = false;
    for (let attempt = 0; attempt < ATTEMPTS && !made; attempt++) {
      if (attempt > 0 && p.shouldStop()) break;
      // the fixed seed first (unless this is a fresh roll); the image service sometimes refuses a picture, and a new seed usually gets past it
      const seed = attempt === 0 && !p.fresh ? slides[i].seed : newSeed();
      try {
        const r = await generateSlideImage(p.api, SHOWCASE_DECK, { ...slides[i], seed }, { anchors: p.anchors, on: p.on, notes: p.notes }, p.crop);
        if (r.ok) { slides = slides.map((s, k) => (k === i ? { ...s, image: r.image, seed } : s)); p.onSlides(slides); made = true; } else message = r.message;
      } catch (e) {
        message = e instanceof Error ? e.message : 'The picture could not be made.';
      }
    }
    if (!made) failed.push({ index: i, caption: slides[i].caption, message });
    done++;
  }
  p.onStep({ done, total: todo.length, label: '' });
  return { ok: true, slides, made: done - failed.length, failed, stopped };
}
