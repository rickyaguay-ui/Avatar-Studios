// Four personal starters for the class presentation. Each is ONE generation: the blanks name the anchor photos they use
// ({professor}, {me}, {place}), so the people and the place come out together in a single picture. Each has its own narration
// that explains what that step shows. {myName} and {profName} in the narration are swapped for the names typed in the anchor bar.
import { rolesIn, type AnchorRole } from './anchors';
import type { Fields } from './promptRecord';

export interface PersonalStarter {
  id: string;
  label: string;            // pick-list name
  blurb: string;            // what it shows, one line
  caption: string;          // on-screen text (slides)
  narration: string;        // what the narrator says; explains what the step does
  sentence: string;         // the same idea in plain words (fills the "describe it" box)
  fields: Partial<Fields>;  // the blanks, with {role} names for anchor photos
}

export const PERSONAL_STARTERS: PersonalStarter[] = [
  {
    id: 'me-professor',
    label: 'My professor: mosaic classroom',
    blurb: 'Uses the Professor photo. One photo in, a new scene out: same face, new look.',
    caption: 'My professor, in one generation',
    narration: 'First, {profName}, since this is his class. I gave Avatar Studios one photo of him, and in one generation it put him in a new scene: same face, new look. The photo is never saved.',
    sentence: 'The professor teaching at a whiteboard of neural network diagrams in a bright college classroom, stained-glass mosaic art, warm light.',
    fields: {
      subject: '{professor}', action: 'teaching at a whiteboard covered in neural network diagrams', setting: 'a bright college classroom with tall windows',
      lighting: 'warm light glowing through stained glass', style: 'stained-glass mosaic art, glowing gold, green and blue tiles', camera: 'medium shot', mood: 'inspiring',
    },
  },
  {
    id: 'me-builder',
    label: 'Me: the builder at night',
    blurb: 'Uses the Me photo. The fill-in-the-blanks idea: who, doing what, where, light, look, camera, mood.',
    caption: 'Me, the builder',
    narration: 'This is me, {myName}. Same idea: one photo, one prompt, one generation. Every part of the prompt is a blank I can change: who, doing what, where, the light, the look, the camera and the mood.',
    sentence: 'Me building Avatar Studios on a laptop late at night at Rose State College, screens glowing with colorful avatars, cinematic.',
    fields: {
      subject: '{me}', action: 'building Avatar Studios on a laptop, screens glowing with colorful avatars', setting: 'a dark late-night study room at a college',
      lighting: 'warm desk lamp light and a cool glow from the screens', style: 'cinematic film still, soft film grain', camera: 'medium shot', mood: 'determined',
    },
  },
  {
    id: 'rose-state',
    label: 'Rose State: both of us on campus',
    blurb: 'Uses the Place, Me and Professor photos. Three references guide one picture; up to four are allowed.',
    caption: 'Rose State College',
    narration: 'Now the place. A photo of Rose State is a third reference, so the campus is real and the two of us are placed in it. Up to four photos can guide a single picture.',
    sentence: 'Me and the professor standing side by side in front of Rose State College, smiling, golden hour.',
    fields: {
      subject: '{me} and {professor}', action: 'standing side by side, smiling', setting: 'in front of {place}',
      lighting: 'warm golden-hour light', style: 'photorealistic photograph', camera: 'wide shot', mood: 'proud',
    },
  },
  {
    id: 'finals-project',
    label: 'The project: finals day',
    blurb: 'Uses the Me photo. Explains the engine: messy words, structured fields, one fixed prompt.',
    caption: 'Avatar Studios: the finals',
    narration: 'And this is the project, built for AI/ML 1003. My messy words become structured fields, the fields become one prompt in a fixed order, and the model makes one picture. Same input, same prompt, every time.',
    sentence: 'Me presenting Avatar Studios to the class on finals day, pointing at a huge screen of glowing avatars, soft illustration.',
    fields: {
      subject: '{me}', action: 'presenting Avatar Studios, pointing at a huge screen filled with glowing avatars', setting: 'a college classroom on finals day',
      lighting: 'bright classroom light with glowing screens', style: 'soft digital illustration, warm colors', camera: 'wide shot', mood: 'triumphant',
    },
  },
];

export const findPersonal = (id: string): PersonalStarter | undefined => PERSONAL_STARTERS.find((p) => p.id === id);

/** Which anchor photos a starter uses. */
export const personalNeeds = (p: PersonalStarter): AnchorRole[] => rolesIn(p.fields);
