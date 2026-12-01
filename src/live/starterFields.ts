// Structured prompt fields for each starter scene, so the prompt boxes (subject, action, setting, lighting, style,
// camera, mood) are filled correctly instead of being guessed from the sentence. Keyed by starter id.
import type { Fields } from './promptRecord';

const f = (setting: string, lighting: string, style: string, camera: string, mood: string, subject = '', action = ''): Partial<Fields> =>
  ({ subject, action, setting, lighting, style, camera, mood });

const MOSAIC = 'stained-glass mosaic art, glowing gold, green and blue tiles';
const BOARD = f('a college classroom with a large whiteboard that fills most of the frame', 'glowing colored light through stained glass', MOSAIC, 'medium shot from behind', 'focused',
  'a bearded instructor in a plaid shirt, seen from behind', 'writing on the whiteboard, which reads FINALS PRESENTATION TODAY in big block letters');

export const STARTER_FIELDS: Record<string, Partial<Fields>> = {
  'student-tiktok-finals': f('a cozy college library at night with tall wooden bookshelves and a student desk with a laptop', 'warm lamp light', 'photorealistic photograph', 'wide shot', 'cozy'),
  'student-tiktok-study': f('a college study room at 2 a.m. with dark windows and a table covered in laptops, notebooks and coffee cups', 'warm desk lamp light', 'photorealistic photograph', 'medium shot', 'cozy'),
  'student-tiktok-finalsday': BOARD,
  'student-pwa-story': f('a sunlit college lecture hall with wooden seats and big windows', 'warm natural window light', 'photorealistic photograph', 'wide shot', 'calm'),
  'student-pwa-present': f('a modern student union lounge with soft couches and large windows over a green campus', 'bright natural window light', 'photorealistic photograph', 'wide shot', 'calm'),
  'student-pwa-finalsday': BOARD,
  'student-android-three': f('a cheerful dorm room desk with a laptop and a plant', 'soft evening string lights', 'photorealistic photograph', 'medium shot', 'cozy'),
  'student-android-face': f('a sunny college courtyard with a stone fountain, benches and blooming trees', 'bright sunlight', 'photorealistic photograph', 'wide shot', 'joyful'),
  'student-android-finalsday': BOARD,
  'ai-tiktok-prompt': f('a futuristic data center corridor with glowing blue server racks', 'cool blue glow with soft light trails', 'cinematic film still', 'wide shot', 'mysterious'),
  'ai-tiktok-sentence': f('a dark futuristic lab with floating glowing data streams and a large holographic display', 'glowing blue and gold light', 'cinematic film still', 'wide shot', 'mysterious'),
  'ai-pwa-visible': f('a modern classroom with a large whiteboard covered in neural network diagrams and a bright projector screen', 'bright overhead light', 'photorealistic photograph', 'wide shot', 'calm'),
  'ai-pwa-presenter': f('a sleek research lab with glass walls and glowing monitors, a city skyline at dusk behind it', 'dusk light with glowing screens', 'cinematic film still', 'wide shot', 'calm'),
  'ai-android-pipeline': f('an abstract glowing circuit board landscape with floating light particles', 'glowing deep blue and gold light', '3D render', 'wide shot', 'serene'),
  'ai-android-how': f('a calm server room with rows of softly lit racks, clean and minimal', 'cool teal and amber light', 'photorealistic photograph', 'wide shot', 'calm'),
};
