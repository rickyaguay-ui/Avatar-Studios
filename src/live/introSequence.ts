// The Live intro: Ricky's five welcome clips, then The Deadline showcase video, then it stops
// (the talk goes straight into the anchor-to-fantasy demo). Captions are the spoken lines, as written in his handoff.
export interface IntroClip { id: string; title: string; src: string; poster: string; caption: string }

const clip = (n: number, title: string, caption: string): IntroClip =>
  ({ id: `intro-${n}`, title, src: `/intro-video/intro-${n}.mp4`, poster: `/intro-video/intro-${n}.jpg`, caption });

const showcase = (id: string, title: string, file: string): IntroClip =>
  ({ id, title, src: `/showcase/${file}.mp4`, poster: `/showcase/${file}.jpg`, caption: '' });

export const INTRO_SEQUENCE: IntroClip[] = [
  clip(1, 'Welcome', "Hello AI class and welcome to Avatar Studios. Everything you're looking at was created with the app. Let me tell you why I built it. Then I'll show you what it can do."),
  clip(2, 'The Problem', 'I built a lot of software and I got tired of jumping to several free tier platforms and different models, wrestling each one to keep the likeness across several generations.'),
  clip(3, 'The Work', 'I built this app to fix that problem. Avatar Studios is wired to Gemini, Cloudflare FLUX, and ElevenLabs API keys: all three platforms, one location.'),
  clip(4, 'Breakthrough', "The real breakthrough isn't gathering up API keys correctly or placing it in the correct folder in the right order. It's not even making it work for this presentation."),
  clip(5, 'The Reveal', "It's the anchored likeness and proportion that affords the ability to create videos like the ones you're watching, but also... videos like these. Enjoy!"),
  showcase('deadline', 'The Deadline', '01_The_Deadline_AI_ML_1003_Room_211'),
];
