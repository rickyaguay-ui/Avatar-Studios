# Avatar Studios Live: handoff for the next session

Written Nov 18 2026. Read this first. Everything below was verified against the live state that day.

## Where things stand
- **Repo:** `C:\Users\ricky\code\avatar-studios-live` is a git worktree of `C:\Users\ricky\code\Avatar-Studios`, branch `live-deploy`.
  HEAD `938e68d` is pushed and deployed. Worktree is clean.
- **Live site:** https://avatar-studios-live.vercel.app, production `dpl_B472HVT1xRgP2JDymDyvwDyMzgcb`, Ready.
- **Demo site:** https://avatar-studios.vercel.app. Untouched. Newest *production* deployment is ~2 days old. Pushing branches creates demo *preview* deployments only.
- **Lock screen (contest entry, already submitted):** https://avatar-studios-lockscreen.vercel.app, folder `C:\Users\ricky\code\avatar-studios-lockscreen` (not a git repo, CLI-deployed). Do not redeploy it unless asked.
- **PRs (both open):** #4 `cloudflare-images` (ready for review), #5 `live-deploy` (DRAFT, stacked on #4). Nothing is merged. Ricky merges.
- **Dev server:** `npm run dev` on port 3000 may still be running from the showcase (stop it with `netstat -ano | grep :3000` then `taskkill //PID <pid> //F`).

## Update Dec 1 2026: what was added since the Nov 18 notes
**Deployed (HEAD `0483ca3`, https://avatar-studios-live.vercel.app):** app intro slideshow (`LiveIntro.tsx`, `public/intro/`; slide 7 sign repainted to "AI/ML 1003, Room 211"), header Intro/Walkthrough buttons, Format-step save-image cards, caption/square layout fixes, Install button only on the Android frame, prompt bundle removed from Live, Starter ideas (Student life / The AI behind the app), the Slideshow step (builder, player, narration, .pptx with fade + auto-advance + notes, MP4/WebM video, pictures .zip), the first single-photo anchor, and `POST /api/outline` (Workers AI text model on the same token, fixed-template fallback).

**Built after that, NOT committed or deployed until Ricky says "Deploy it":**
- **Named anchor photos** (`anchors.ts`, `AnchorPanel.tsx` = `AnchorBar`, shown at the top of EVERY Live screen via `Shell` in `App.tsx`): four slots, me / professor / place / extra, shrunk JPEGs in memory only, permission tick for people. State: `anchors` by role, `anchorOn`, `names` (for narration).
- **One generation = people + place + look.** Blanks name photos with `{me}`, `{professor}`, `{place}`, `{extra}`. `resolveFields` numbers the reference images in order of first appearance (fixed blank order) and swaps in "the student in image 1" etc., or a plain stand-in if the photo is missing. `refRule` tells the model what each image is. FLUX.2 klein multi-reference (up to 4) through `/api/edit-image` `images: [...]`. Each picture version remembers its `refs` so Regenerate/Edit keep the same photos.
- **Template engine** (`templates.ts`, `BlanksForm.tsx`): the seven blanks (Who, Doing what, Where, Light, Look, Camera, Mood); messy words are parsed into them by the fixed-rule parser, blanks can be edited by hand, and a "What will be sent" box shows the exact prompt and which photo is which image. Used in the scene panel and, per slide, in "blanks mode".
- **Personal starters** (`personal.ts`): four one-generation starters with their own narration (professor, me, Rose State, the project); a third pick list in Starter ideas and a deck "My presentation". **Final presentation deck** (`finalDeck.ts`): nine slides that follow the AIML 1003 final talk; the professor goes from photorealistic to stained-glass avatar one step per slide (`LOOK_LADDER`). Script for the talk: `C:UsersickyDownloadsAvatar-Studios-final-presentation-script.md` (not in the repo).
- **My presentation slideshows** (`showcase.ts`, `MyPresentation.tsx`, inside Starter ideas on the Format step; NOT deployed): pick "Slideshow: my professor / me, photo to fantasy" in the My presentation list, press **Generate from the anchor photo**, and the anchor becomes 8 pictures, one generation each: slide 1 is the real person beside a glowing hologram twin at Rose State (concept image from Ricky), then astronaut, inventor, Renaissance scholar, 3D animated, cyberpunk, stained glass, fantasy wizard. Same fixed templates and seeds for both decks; only the anchor photo changes. A refused picture ("flagged") is retried up to 3 times with new seeds. **Play slide deck** (a row with both decks, plus a button in each card) opens a full-screen player: autoplay, Space and arrow keys, Esc closes, seconds per slide, optional corner anchor photo and an on-screen table of the prompt blanks. Also per-slide new picture, Make every picture new, Build PowerPoint, Edit in the Slideshow step. State: `showcase`, `showcaseSel`, `showcaseRun` in `state.tsx`. Tests: `showcase.test.tsx`.
- **Likeness fix:** the reference rule no longer says "glasses" (the model added glasses to a person who has none) and `{me}` now reads "the person in image N" (was "the student"); prompts avoid forced smiles. A face can still drift (a beard, say): use the new-picture button on that slide. An optional "describe me" note per anchor photo is the next idea.
- **Describe the photo (notes):** optional text per photo (`anchorNotes` in state; a box in the My presentation card and "Describe the photos" in the Anchor bar) is added to that photo's reference rule as `Details: ...`, e.g. "clean-shaven, short dark hair, blue eyes". Say what the photo shows, positively: naming features the person does NOT have makes the model add them (the old rule said "glasses" and added glasses; "only the facial hair and glasses the photo shows" added glasses and a goatee). A face is lost when the person looks down or the style is cartoonish, so the scholar looks at the camera with no hat, 3D is semi-realistic, and stained glass spells out "face, hair and clothes made of tiles". Prompt tests were run on Ricky's own photo only, never the professor's.
- **Dev and testing notes:** the Browser pane runs this worktree through `preview_start` name `live` (entry added to `C:\Users\ricky\code\Avatar-Studios\.claude\launch.json`, untracked). A deck keeps the blanks it was built with, so after editing a template reload the page and build the deck again. Slides where the person looks down or wears a hat lose the face: the inventor now holds the blueprint up and looks at the camera. Re-roll a single slide with the circular-arrow button under its picture; the stained-glass slide sometimes keeps a bit of the photo's room behind the window, so re-roll it if so.
- **Cloudflare free allowance:** Workers AI gives 10,000 neurons a day (resets 00:00 UTC, 6 pm Central). One 8-picture deck is about 800-1,000 neurons (~100 per klein picture with 1-2 references). Testing on Dec 1 used it up (HTTP 502 "used up your daily free allocation"). Do not spend it before the talk; generate both decks the night before or that morning and keep the tab open. No billing changes were made.
- Not built yet (design agreed in chat): an AI "catcher" that turns messy words into the structured blanks JSON (Workers AI, schema-validated, regex parser as fallback); a bundle library (place/light/look/camera/mood chips) beyond the starters.
- Verified in the in-app browser on Dec 1: three anchors in the bar, a Rose State picture from 3 references in one call, all nine final-deck slides generated (about 3 minutes), the look ladder reads correctly. 157 tests, both builds pass; Demo bundle has none of the new strings.
- The rubric says to present the **midterm version** (the Demo site) and the Live site is "what I built since"; the script covers both.
- Costs: klein ~26 neurons per 512x512 output tile and ~5 per input tile; a 3-reference 1024x576 slide is roughly 100-150 neurons, free allocation 10,000 neurons/day. Narration uses ElevenLabs characters.

## Commits on live-deploy (newest first)
`938e68d` Voice fix (empty script, help text) | `9c9be17` export rename/Save as/Share + OG tags | `ba837a6` image editing, prompt record, history | `a28d2b0` narrator avatar sync + small-square selector | `07846b8` AI scenes | `ffa0669` round 2 (walkthrough, portrait builder, integrations, Root Directory build) | `309f0e9` hosted Live deploy | `f0fc70e` (PR #4) Cloudflare FLUX provider.

## Rules (non-negotiable)
- No commit/push/deploy without Ricky's explicit word ("Deploy it" was given; ask again for new work).
- Demo mode, `src/demo/`, and the root `vercel.json` must never change. Live-only code goes in `src/live/` or behind `APP_MODE === 'live'`.
- Never type, print, log, or commit the access code, tokens, or `.env` values. The access code is entered by Ricky only.
- Never touch Cloudflare billing/dashboard or Vercel account settings without asking. Deploy only to `avatar-studios-live`.

## How to work
```
cd C:\Users\ricky\code\avatar-studios-live
npm run dev          # http://localhost:3000 (reads .env; IMAGE_PROVIDER not needed)
npm run lint         # tsc --noEmit
npm test             # tsx --test: 157 tests, no network, Cloudflare is mocked
npm run build        # live bundle -> dist/
npm run build:demo   # demo bundle -> dist-demo/ (must still build)
```
Deploy: `git push origin live-deploy` (creates a Git preview build), then `vercel deploy --prod --yes` from the worktree root. Verify with `vercel inspect <url>`, curl the API routes (expect 401 without the access code), and check the bundle for 0 "gemini|hedra" strings.

## Vercel setup for avatar-studios-live (do not change casually)
Root Directory `live`, source files outside root enabled. Build config is `live/vercel.json`: install `cd .. && npm ci`, build `cd .. && npx vite build --outDir live/dist --emptyOutDir`, output `dist`, rewrite `/api/*` to `live/api/index.ts` (which imports `../../server.js`). The project is Git-linked to the repo, production branch `main`: **merging to main will build Live for this project and Demo for `avatar-studios`**. Env vars (Production + Preview): CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, IMAGE_PROVIDER=cloudflare, ELEVENLABS_API_KEY, ELEVENLABS_MODEL_ID, ELEVENLABS_VOICE_MESA, ELEVENLABS_VOICE_REED, APP_ACCESS_CODE. No Gemini/Hedra.

## Code map (src/live unless noted)
- `LiveAvatar.tsx` portrait builder (Describe box + mic + picks); `portraitOptions.ts` blanks and Mesa/Reed presets.
- `LiveBackdrop.tsx` scene panel; `scene.ts` chips and 16:9 crop.
- `promptRecord.ts` structured prompt (subject, action, setting, lighting, style, camera, mood, seed): fixed-rule parser, merge, one fixed assembly order, refiners. `history.ts` versions with undo/redo/use. `imageActions.ts` generate/edit orchestration. `ImageEditor.tsx` the Edit UI.
- `narrator.ts`, `NarratorPanel.tsx` narrator avatar (empty placeholder until built) + small-square selector. Frames: `src/studio/Frames.tsx` (`live` prop; Demo path unchanged).
- `ExportFiles.tsx`, `exporter.ts` file names, Save as, Share. `neutral.ts` Live example (no Mesa/Reed script). `integrations.ts`, `guide.ts`, `LiveGuide.tsx` Live-only text. `dictation.ts` browser mic.
- State: `src/studio/state.tsx` (`makeReducer(live)`; Live keeps one avatar across formats). Provider: `src/services/liveProvider.ts`.
- Server: `server.ts` routes `/api/generate-image`, `/api/generate-backdrop`, `/api/edit-image` (1-4 reference images), `/api/outline`, `/api/elevenlabs-speech`, `/api/integrations/status`; access-code middleware on `/api/*` except GET status.
- Build: `vite.config.ts` adds Open Graph/Twitter tags + `src/live/og-cover.png` for the Live build only.

## Findings worth remembering
- **FLUX schnell's REST schema rejects `seed`, `width`, `height`** (HTTP 400). New generation uses `@cf/black-forest-labs/flux-2-klein-4b` (seed + exact size, ~10s); schnell is the fallback (square, no seed).
- **Same seed is NOT pixel-identical** (two klein runs differed). Composition is preserved mainly by true editing: klein with `input_image_0` (the current image) works on our token with no credits. The seed method is the fallback and can shift the layout.
- **Cloudflare's safety filter** can flag an edit ("Your output has been flagged..."); the app then falls back to a same-seed regeneration (happened for the "scary AI professor standing over the guy" text).
- **Cloudflare LTX 2.5 Fast video** needs a public HTTPS `image_uri` and *AI Gateway unified billing credits* (HTTP 402 "Insufficient unified billing credits"). Not wired into the app. Ricky must add credits himself if he wants it.
- klein price is unknown; watch Workers AI usage.

## Open items / next steps (highest value first)
1. Ricky: test **Share on his Moto** (untested on a real phone), test mic dictation, and try a real generate/edit on the live site with his access code.
2. Ricky decides when to **merge PR #4 then #5** (retarget #5 to main). After merge confirm both Vercel projects build the right mode.
3. Optional: disconnect Git on avatar-studios-live, or leave (preview builds work with the Root Directory override).
4. Known leftovers: Voice step still shows Mesa/Reed voice cards (no pictures); the customizer canvas starts on a default face (only counts once changed); `src/live/portraitOptions.ts` presets use the example photos; README still describes the old app; `vite.config.ts` uses `__dirname` (warning only).
5. Server still contains an unused-in-prod Gemini image path (no key on Vercel).

## Gotchas
- Git Bash on Windows: prefix `MSYS_NO_PATHCONV=1` for `vercel api /v9/...` and `vercel curl /api/...`. Very large heredocs in the Bash tool fail to parse: write files with the file tool.
- `vercel deploy --local-config` is ignored for build settings; that is why the Root Directory approach exists.
- The in-app browser pane may be hidden (screenshots time out) and has no `navigator.share` or download-to-disk; test those with mocks (see `src/live/export.test.tsx`).
- Screenshots of the three features: `scripts/out/screens/` (gitignored). `scripts/out/` also has throwaway probe scripts and generated sample images; never commit them.
- Not found anywhere: the "48 missions" list Ricky mentioned. Ask him what it refers to.
