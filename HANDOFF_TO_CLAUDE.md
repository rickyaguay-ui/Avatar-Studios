# AVATAR STUDIOS — FINAL PROJECT CONTINUATION & HANDOFF GUIDE
**Date:** November 22, 2026  
**Target Deadline:** December 15th (Final Project Submission)  
**Author:** Antigravity (Google DeepMind)  
**Target Next Agent:** Claude Code / Duet AI / Human Engineer  
**Workspace Path:** `C:\Users\ricky\code\Avatar-Studios`  
**GitHub Remote:** `https://github.com/rickyaguay-ui/Avatar-Studios.git`  
**Active Account:** `rickyaguay-ui`

---

## 1. Executive Summary & Objective

Avatar Studios is an AI-powered asset generation and interactive storytelling studio (Avatars, Backdrops, UI Art, Voice Acting, Music, and Video cutscenes).

**The Final Project Goal:**
1. **Live Backend**: Deploy the full-stack backend (`server.ts`) to a permanent HTTPS hosting provider (Render or Cloud Run).
2. **Android Native Wrap**: Package the application into an Android APK / SDK shell (using Jetpack Compose / WebView with native device hooks).
3. **Security Architecture**: Enforce the **Backend Proxy Pattern** — mobile APK contains zero API keys; all secret calls route through the secured backend proxy.
4. **Final Demo Script**: Prepare the live walkthrough showcasing multi-model orchestration (Gemini + Cloudflare FLUX + ElevenLabs).

---

## 2. Codebase Architecture & Branches

### Dual-Mode System (`vite.config.ts`)
* **Demo Mode** (`npm run build:demo` $\rightarrow$ outputs `dist-demo/`): Client-only bundle designed for static hosts (Vercel). Pre-rendered sample assets, no backend required. Configured via `vercel.json`.
* **Live Mode** (`npm run build` $\rightarrow$ `dist/` + `esbuild server.ts` $\rightarrow$ `dist/server.cjs` $\rightarrow$ `npm start`): Full production Express backend with WebSocket streaming, generative AI endpoints, and secure key proxies.

### Git Branch Landscape
* `main`: Stable base branch.
* `cloudflare-images` *(Current local HEAD)*: Implements Cloudflare FLUX.1 [schnell] as an accelerated, free secondary image provider.
* `live-deploy`: Contains recent UI upgrades:
  * Narrator avatar fixes (syncing to the user's customized avatar).
  * In-app help refresh for editing, voice, and export.
  * Version history for generated images.
  * Export modal upgrade with file naming, Save As, and native sharing.
* `render-deploy`: Contains `render.yaml` blueprint with dynamic `PORT` binding ready for 1-click Render hosting.

---

## 3. Secret Management & Provider Matrix

All secret environment variables live in `C:\Users\ricky\code\Avatar-Studios\.env` (strictly excluded by `.gitignore` — `.env*` and `.env.local` are never committed):

| Service | Key / Config | Purpose | Location in Code |
| :--- | :--- | :--- | :--- |
| **Google Gemini** | `GEMINI_API_KEY` | Character scripts, system instructions, Imagen 3, chat copilot | `server.ts` (lines 20–40) |
| **Cloudflare Workers AI** | `CLOUDFLARE_API_TOKEN`<br>`CLOUDFLARE_ACCOUNT_ID` | FLUX.1 [schnell] text-to-image (fast edge generation) | `server.ts` (`/api/generate-image-cloudflare`) |
| **ElevenLabs** | `ELEVENLABS_API_KEY` | High-fidelity character vocal synthesis | `server.ts` (`/api/elevenlabs-speech`) |
| **Hedra** | `HEDRA_API_KEY` | Character 3 talking portrait animation | `server.ts` (`/api/generate-talking-avatar`) |

> **Crucial Rule for Mobile**: Never move these keys into `src/` or prefix them with `VITE_`. The Android client calls our Express endpoints; our Express endpoints call the AI APIs.

---

## 4. Phase-by-Phase Roadmap for the Next Agent

### Phase 1: Deploy the Live Backend (Render / Cloud Run)
1. Merge `live-deploy` and `render-deploy` into `main` (or a unified `release/final` branch):
   ```powershell
   git checkout main
   git merge origin/live-deploy
   git merge origin/render-deploy
   git merge cloudflare-images
   git push origin main
   ```
2. Verify `server.ts` binds to `process.env.PORT || 3000` and `0.0.0.0`.
3. In **Render Dashboard** (or Google Cloud Run):
   * Connect repo `rickyaguay-ui/Avatar-Studios`.
   * Build Command: `npm install && npm run build`
   * Start Command: `npm start`
   * Add Environment Variables: `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ELEVENLABS_API_KEY`.
4. Test health endpoint: `https://<your-app>.onrender.com/api/chat`.

### Phase 2: Android SDK & Native App Wrapper
1. Use the **Android CLI plugin** already installed on this machine (`android-cli-plugin@antigravity-plugins-official`).
2. Project Structure:
   * Scaffold a modern Android app in `C:\Users\ricky\code\Avatar-Studios\android` (or standalone repository).
   * Framework: **Kotlin + Jetpack Compose** hosting an Android `WebView` pointing to the deployed backend URL.
3. Configure `AndroidManifest.xml`:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
   <application
       android:hardwareAccelerated="true"
       android:usesCleartextTraffic="false"
       ...>
   ```
4. Configure Native WebView Settings:
   * Enable JavaScript (`settings.javaScriptEnabled = true`).
   * Enable DOM storage (`settings.domStorageEnabled = true`).
   * Handle WebRTC / Audio permissions for voice playback and live microphone interaction.
   * Add `DownloadListener` so avatar exports and audio files save directly to the Android `Download/` folder.

### Phase 3: Final Demo Presentation Defense
When presenting to professors / reviewers, highlight these engineering decisions:
1. **Security & Grading Rubric**: Explain why raw keys are omitted from the client APK (preventing decompilation attack vectors).
2. **Provider Redundancy**: Demo both Gemini/Imagen and Cloudflare FLUX to demonstrate fault tolerance.
3. **Turnkey Export Profiles**: Showcase the Export Hub where avatars can be exported specifically formatted for Android (mdpi/hdpi/xhdpi/xxhdpi density buckets).

---

## 5. Quick Healthcheck Commands

```powershell
# Check current git status
cd C:\Users\ricky\code\Avatar-Studios
git status

# Start local server for immediate testing
npm run dev

# Run static type check / build verification
npm run lint
npm run build
```
