// The final-project deck: nine pictures that follow the talk (opening, part one, part two, part three, close). The running joke is the
// professor: photorealistic on slide 1, then one step more "avatar" on every slide, until slide 9 is stained glass (the Avatar Studios look).
// Each slide is ONE generation; the blanks name the anchor photos ({professor}, {me}). Names in the narration come from the anchor bar.
import type { Fields } from './promptRecord';

export const LOOK_LADDER: string[] = [
  'photorealistic photograph, natural light',
  'photorealistic photograph with a faint painted texture',
  'cinematic film still with a painterly color grade',
  'digital painting, realistic proportions, visible brush strokes',
  'soft digital illustration, warm colors',
  'comic book illustration, bold ink lines',
  '3D animated character render, smooth stylized features',
  'flat vector illustration, clean simple shapes',
  'stained-glass mosaic art, the people too made of glowing gold, green and blue glass tiles',
];

export interface FinalSlide { part: 'open' | 'one' | 'two' | 'three' | 'close'; caption: string; narration: string; sentence: string; fields: Partial<Fields> }

const F = (look: number, f: Omit<Fields, 'style'>): Partial<Fields> => ({ ...f, style: LOOK_LADDER[look] });

export const FINAL_SLIDES: FinalSlide[] = [
  {
    part: 'open', caption: 'Final Project: Avatar Studios',
    narration: "Good morning. I'm {myName}, and this is Avatar Studios. {profName} is in my slides, photorealistic for now. Watch what happens to him.",
    sentence: 'Me presenting in a college classroom, waving hello, with the professor in the front row smiling, photorealistic.',
    fields: F(0, { subject: '{me} presenting, with {professor} in the front row', action: 'waving hello to the class while the professor smiles with his arms crossed', setting: 'a college classroom at Rose State', lighting: 'bright natural classroom light', camera: 'wide shot', mood: 'friendly and a little nervous' }),
  },
  {
    part: 'one', caption: 'The problem: an intro takes a whole team',
    narration: 'The problem: a good intro needs a designer, a voice actor and an editor. Most of us have none. And the AI that could help needs a prompt nobody normal writes.',
    sentence: 'The professor juggling a camera, a microphone, a laptop and a paintbrush, looking overwhelmed at a cluttered desk.',
    fields: F(1, { subject: '{professor}', action: 'juggling a camera, a microphone, a laptop and a paintbrush, looking overwhelmed', setting: 'a cluttered desk in a college classroom', lighting: 'warm classroom light', camera: 'medium shot', mood: 'overwhelmed but funny' }),
  },
  {
    part: 'one', caption: 'The prototype: blanks in, one picture out',
    narration: 'So Avatar Studios turns it into fill-in-the-blanks: who, doing what, where, light, look, camera, mood. One prompt, in a fixed order, makes one picture. The app owns the prompt, not the AI.',
    sentence: 'The professor and me in front of a huge screen of glowing portraits, the professor pointing at it curiously.',
    fields: F(2, { subject: '{professor} and {me}', action: 'standing in front of a huge screen showing colorful glowing portraits, the professor pointing at it curiously', setting: 'a college classroom with a projector screen', lighting: 'cool glow from the projector screen', camera: 'medium shot', mood: 'curious' }),
  },
  {
    part: 'one', caption: 'Live demo',
    narration: 'Live demo. One photo of {profName} in, one new picture out: same face, new look. Change one blank, press generate, and the whole picture changes.',
    sentence: 'Me typing at a laptop while a glowing portrait forms on the screen and the professor leans over my shoulder.',
    fields: F(3, { subject: '{me} and {professor}', action: 'typing at a laptop while a glowing portrait forms on the screen, the professor leaning over the shoulder', setting: 'a college computer lab', lighting: 'cool glow from the screens', camera: 'over-the-shoulder medium shot', mood: 'exciting' }),
  },
  {
    part: 'two', caption: 'Scope: planned vs. built',
    narration: 'My scope was a big studio. The right-sizing feedback cut it to one flow. I dropped what cost money and grew what mattered: the prompt engine, anchor photos and slideshows.',
    sentence: 'The professor in his office holding a paper covered in red pen marks, raising one eyebrow.',
    fields: F(4, { subject: '{professor}', action: 'holding a marked-up paper full of red pen crossings-out, raising one eyebrow', setting: 'an office with shelves of books', lighting: 'warm desk lamp light', camera: 'medium shot', mood: 'thoughtful' }),
  },
  {
    part: 'two', caption: 'Feedback to the AI, getting sharper',
    narration: "My feedback to the AI got sharper: from 'I don't like it' to functionality, mechanics, design and appearance, with tests and screenshots. Same AI, very different results.",
    sentence: 'Me giving instructions to a friendly robot at a whiteboard split into four boxes, the professor grading with a stamp.',
    fields: F(5, { subject: '{me} and {professor}', action: 'giving instructions to a friendly robot at a whiteboard split into four boxes with a gear, a wrench, a ruler and a paintbrush, the professor grading with a stamp', setting: 'a classroom whiteboard', lighting: 'bright classroom light', camera: 'wide shot', mood: 'playful' }),
  },
  {
    part: 'two', caption: 'What I learned about how I learn',
    narration: 'Building this deck taught me to explain my own engine in one sentence. I learn by arguing with the AI, and the real skill is saying exactly what, where and how I will check it.',
    sentence: 'Me studying late at night with a friendly glowing AI orb beside me and the professor peeking through the doorway.',
    fields: F(6, { subject: '{me}', action: 'studying late at night with a friendly glowing AI orb beside me, notes everywhere, {professor} peeking through the doorway', setting: 'a cozy study room at night', lighting: 'warm lamp light', camera: 'medium shot', mood: 'reflective' }),
  },
  {
    part: 'three', caption: 'My future: learning and work',
    narration: 'My future: the job nobody wrote down is deciding what is right and checking it. I will write the contract first, then test against it, and build tools that make good AI easy.',
    sentence: 'Me and the professor walking side by side toward a bright sunrise along a road lined with glowing screens.',
    fields: F(7, { subject: '{me} and {professor}', action: 'walking side by side toward the camera along a road lined with glowing screens, a bright sunrise behind them', setting: 'a path leading from a college campus to the horizon', lighting: 'golden sunrise light', camera: 'medium shot, walking toward the camera', mood: 'hopeful' }),
  },
  {
    part: 'close', caption: 'Thank you. Questions?',
    narration: 'Thank you. {profName}, you are now fully stained glass. Questions?',
    sentence: 'The professor and me standing proudly side by side in a classroom of stained-glass windows, the professor raising a hand.',
    fields: F(8, { subject: '{professor} and {me} as stained-glass mosaic figures', action: 'standing proudly side by side, the professor raising a hand as if to ask a question', setting: 'a classroom with tall stained-glass windows', lighting: 'colored light glowing through stained glass', camera: 'medium shot', mood: 'triumphant' }),
  },
];
