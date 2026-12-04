// Live-mode starter ideas: ready-made script + scene pairs for class. Fixed text only (no AI call to write them).
// Two packs, each with a different voice and look, and each format gets its own angle.
import type { FormatId } from '../types';

export interface Starter { id: string; label: string; script: string; scene: string }
export interface StarterPack { id: 'student' | 'ai'; name: string; blurb: string; byFormat: Record<FormatId, Starter[]> }

export const STARTER_PACKS: StarterPack[] = [
  {
    id: 'student', name: 'Student life', blurb: 'Warm, first person, a student sharing their class project.',
    byFormat: {
      tiktok: [
        { id: 'student-tiktok-finals', label: 'Finals week POV',
          script: "POV: it's finals week and my AI class project talks back. I built Avatar Studios for AI/ML 1003 at Rose State. Pick a look, give it a voice, hit play. Built by a student, for students.",
          scene: 'a cozy college library at night with warm lamps, tall wooden bookshelves and a student desk with a laptop' },
        { id: 'student-tiktok-study', label: '2 a.m. study group',
          script: 'Study group at 2 a.m.? Meet my AI avatar. I made it for my AI/ML 1003 final. No camera and no editing skills, just my words. Try it.',
          scene: 'a college study room at 2 a.m. with dark windows, a table covered in laptops, notebooks and coffee cups, lit by warm desk lamps' },
        { id: 'student-tiktok-finalsday', label: 'Finals day in class',
          script: "It's finals presentation day in AI/ML 1003. My professor is at the board and my AI avatar is up first. Built at Rose State with Avatar Studios. Wish me luck.",
          scene: "Stained-glass mosaic art style, glowing gold, green and blue tiles. Medium shot of a bearded instructor in a plaid shirt, seen from behind, writing on a large whiteboard that fills most of the frame. The board reads FINALS PRESENTATION TODAY in big block letters." },
      ],
      pwa: [
        { id: 'student-pwa-story', label: 'Your college story',
          script: 'Your college story, told by an avatar. Avatar Studios turns a few typed lines into a narrated intro. Built for AI/ML 1003 at Rose State College. Make yours in minutes.',
          scene: 'a sunlit college lecture hall with wooden seats, big windows and a warm glow' },
        { id: 'student-pwa-present', label: 'Present like you planned',
          script: 'Present like you planned for weeks. Build an avatar, add a voice, and share it for class, clubs or your next project. Made by a student for students.',
          scene: 'a modern student union lounge with soft couches, large windows and a view of a green campus' },
        { id: 'student-pwa-finalsday', label: 'Finals day in class',
          script: "Finals presentation today. Avatar Studios was built for AI/ML 1003 at Rose State College. Pick a format, build an avatar, add a voice, and present it. Make yours today.",
          scene: "Stained-glass mosaic art style, glowing gold, green and blue tiles. Medium shot of a bearded instructor in a plaid shirt, seen from behind, writing on a large whiteboard that fills most of the frame. The board reads FINALS PRESENTATION TODAY in big block letters." },
      ],
      android: [
        { id: 'student-android-three', label: 'Three steps to start',
          script: 'Welcome to Avatar Studios. Step one: pick a format. Step two: design your avatar. Step three: give it a voice. A student project from AI/ML 1003.',
          scene: 'a cheerful dorm room desk with a laptop, a plant and string lights, soft evening light' },
        { id: 'student-android-face', label: 'Your project gets a face',
          script: 'Welcome, student. Your class project just got a face. Build an avatar, write what it says, then share it. Made at Rose State.',
          scene: 'a sunny college courtyard with a stone fountain, benches and blooming trees' },
        { id: 'student-android-finalsday', label: 'Finals day in class',
          script: "Welcome to finals day. Today is the AI/ML 1003 presentation. Pick a format, build your avatar, give it a voice. Avatar Studios, made at Rose State.",
          scene: "Stained-glass mosaic art style, glowing gold, green and blue tiles. Medium shot of a bearded instructor in a plaid shirt, seen from behind, writing on a large whiteboard that fills most of the frame. The board reads FINALS PRESENTATION TODAY in big block letters." },
      ],
    },
  },
  {
    id: 'ai', name: 'The AI behind the app', blurb: 'Confident explainer showing how generative AI works.',
    byFormat: {
      tiktok: [
        { id: 'ai-tiktok-prompt', label: 'Prompt to portrait',
          script: 'How does an AI avatar get made? A prompt becomes a portrait. A script becomes a voice. I built Avatar Studios for AI/ML 1003 to show how. Every image comes from a model you can edit.',
          scene: 'a futuristic data center corridor with glowing blue server racks and soft light trails' },
        { id: 'ai-tiktok-sentence', label: 'One sentence in, one face out',
          script: "One sentence in, one face out. Watch a text prompt turn into a portrait with generative AI. Then edit it. Then give it a voice. That's Avatar Studios.",
          scene: 'a dark futuristic lab with floating glowing data streams and a large holographic display' },
      ],
      pwa: [
        { id: 'ai-pwa-visible', label: 'Generative AI, made visible',
          script: 'Generative AI, made visible. Avatar Studios shows how text prompts become images and voices. Every step is editable, with version history. An AI/ML 1003 final project.',
          scene: 'a modern classroom with a large whiteboard covered in neural network diagrams and a bright projector screen' },
        { id: 'ai-pwa-presenter', label: 'From prompt to presenter',
          script: 'From prompt to presenter. See exactly how a structured prompt shapes an AI portrait. Change one word and watch the result change.',
          scene: 'a sleek research lab with glass walls, glowing monitors and a city skyline at dusk' },
      ],
      android: [
        { id: 'ai-android-pipeline', label: 'Meet the pipeline',
          script: 'Meet the pipeline. Prompt becomes image. Script becomes voice. Both stay editable. Avatar Studios, an AI/ML 1003 project.',
          scene: 'an abstract glowing circuit board landscape in deep blue and gold with floating light particles' },
        { id: 'ai-android-how', label: 'How it works',
          script: 'How it works. First, you describe. Next, a model generates. Finally, you refine and keep every version. Welcome to Avatar Studios.',
          scene: 'a calm server room with rows of softly lit racks, cool teal and amber light, clean and minimal' },
      ],
    },
  },
];

export const startersFor = (pack: StarterPack['id'], format: FormatId): Starter[] =>
  STARTER_PACKS.find((p) => p.id === pack)?.byFormat[format] ?? [];

export const findStarter = (id: string): Starter | undefined =>
  STARTER_PACKS.flatMap((p) => Object.values(p.byFormat).flat()).find((s) => s.id === id);
