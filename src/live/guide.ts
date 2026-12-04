// Live-mode guide text. Text only: no narration audio of any kind.
import type { StepId } from '../studio/state';

export interface GuideEntry { title: string; say: string; can: string[] }

export const WELCOME: GuideEntry = {
  title: 'Welcome to Avatar Studios',
  say: 'Welcome. In Live mode you build everything yourself: pick a format, design an avatar, give it a voice, preview the result, and build a slideshow. Nothing here is pre-recorded. The whole run takes a few minutes.',
  can: ['Seven steps run left to right along the top.', 'Press "Help me set this up" in the top right at any time for a rundown of the screen you are on.'],
};

export const GUIDE: Record<StepId, GuideEntry> = {
  format: {
    title: '1. Format',
    say: 'Pick what you are making: a TikTok or Reel, a web intro for a PWA, or an Android app intro. This sets the screen shape and the starting script.',
    can: ['Choose TikTok / Reel, PWA web intro, or Android app intro.', 'The choice sets the frame shape used in Preview.', 'Anchor photos (the bar at the top of every screen): add up to four named photos, you, your professor, a place and an extra. They guide ONE picture, so the people and the place come out together.', 'Starter ideas: "My presentation" has two slideshows and four one-picture starters. Pick "Slideshow: my professor, photo to fantasy" or "Slideshow: me, photo to fantasy", press Generate from the anchor photo, and the photo becomes eight pictures, from the glowing twin to a fantasy wizard. Then press Play slide deck and explain how it was made while it runs.', 'The one-picture starters (professor, me, Rose State, the project) fill in the blanks and the narration.','Scene: say it in your own words or fill in the blanks (who, doing what, where, light, look, camera, mood). The "What will be sent" box shows the exact prompt and which photo is image 1, 2, 3.', 'Click a backdrop to change the scenery in the frame.', 'You can come back and change it at any time.'],
  },
  avatar: {
    title: '2. Avatar',
    say: 'Design the face. Use the customizer for a drawn avatar, or build a realistic portrait by filling in the blanks: subject, age, skin tone, hair, build, expression, wardrobe, setting, lighting and style. Add your own words or speak them with the mic, then press Generate portrait.',
    can: ['Customizer: change hair, expression, clothing and more. It updates instantly and costs nothing.', 'AI portrait builder: every blank becomes part of the description. Mesa and Reed are example presets you can load and change.', 'Your own details: type or press the mic to speak extra details, or tick "Use only my text".', 'Starter avatars: click one to use it as the portrait.', 'Anchor photos: the bar at the top of every screen. Your portrait is generated from your first person photo, so it keeps the same face. Photos stay in this page only and are never saved.', 'Your narrator is the avatar you build here. The small square in the frame can show the same avatar, another one, or nothing.','Edit: every generated image has an Edit button, quick refiners, editable prompt fields and Undo, Redo and Use this one for every version.','Backdrops: describe a scene or click a preloaded one to change the scenery behind the avatar.', 'If the site asks for an access code, enter it once. It is remembered on this device.'],
  },
  voice: {
    title: '3. Voice',
    say: 'Choose a narrator voice, then write exactly what it should say. Erase the starting line and type anything, or press Dictate and speak it. Press Play to hear it.',
    can: ['Pick one of the four voices.', 'The script box is yours: select all, delete, and write your own line (up to 500 characters).', 'Dictate turns your speech into text using your browser. It is free and needs no key.', 'Misspelled words get a red underline from your browser. Right-click one to fix it.', 'Press Play to hear the voice say your script.'],
  },
  preview: {
    title: '4. Preview',
    say: 'This previews what you built: your avatar, your script and your chosen voice. Play it, step through each line, and change the backdrop. Turn on Safe zone to see what TikTok covers.',
    can: ['It uses the avatar from step 2 and the script you wrote in step 3. Nothing here is pre-written.', 'Play, pause, step back or forward, or drag the timeline.', 'Pick a backdrop in the panel on the right.', 'Click any line in the script list to jump to that moment.', 'Empty? Go back to Voice and write your script first.'],
  },
  slideshow: {
    title: '5. Slideshow',
    say: 'Build a slideshow of generated pictures, like the intro. Start from a starter slideshow or have an outline written for you, lock one look for every slide, generate the pictures, add narration, then play it and save it.',
    can: [
      'Anchor photos: add yourself, your professor and a place in the bar at the top. Slides filled in as blanks use {me}, {professor} and {place} to put them in the picture.',
      'Starter slideshows: "Final presentation (9 slides)" follows the AIML 1003 final talk, with the professor going from photorealistic to avatar, one step per slide. "My presentation" has four personal slides.',
      'Starter slideshows load a ready outline. "Write the outline" makes one from your topic, and falls back to a fixed outline if the AI writer is unavailable.',
      'Each slide has a caption, a narration line, a picture description and a time on screen. Reorder or delete slides any time.',
      'Generate the missing pictures one after another, or press New picture on a single slide.',
      'Make narration turns each narration line into a voice clip. It uses ElevenLabs characters, and the page tells you how many.',
      'Play it in the page, then save it as a PowerPoint file (fade and auto-advance included), a video, or the pictures.',
    ],
  },
  export: {
    title: '6. Export',
    say: 'Save and share the files you made. Each file has its own name, and the specs list the sizes and formats each platform expects.',
    can: ['Copy specs: the platform size and format checklist.', 'Name your files: every export has its own file name field, pre-filled from your title and format.', 'Download saves it with that name. Save as lets you pick the folder where your browser supports it.', 'Share opens the share sheet on your phone (TikTok, Instagram, Drive and more). If your browser cannot share that file type, it downloads instead and tells you why.'],
  },
  integrations: {
    title: '7. Integrations',
    say: 'See which outside services are connected on this site. Each one shows Configured or Not configured. Keys live on the server and are never typed into this page.',
    can: ['Each card names the service and what it powers.', 'Configured means the server has its key. Not configured means that feature will not work yet.'],
  },
};
