// ONE-TIME voiceover for the 4 showcase videos. Run on Ricky's PC only (same pattern as gen-voice-clips.mjs).
//
//   node scripts/gen-showcase-narration.mjs --dry     print per-line character counts, call nothing
//   node scripts/gen-showcase-narration.mjs           write any missing line to scripts/out/showcase-narration/
//   --force                                           overwrite lines that already exist
//
// Reads from .env (never printed): ELEVENLABS_API_KEY, optional ELEVENLABS_MODEL_ID (default eleven_v3, as server.ts).
// Voices are the app's four ElevenLabs voices (src/studio/voices.ts), one per video, set in showcase-narration.json.
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';

const args = new Set(process.argv.slice(2));
const dry = args.has('--dry');
const key = process.env.ELEVENLABS_API_KEY;
if (!key && !dry) { console.error('ELEVENLABS_API_KEY missing from .env.'); process.exit(1); }
const model = process.env.ELEVENLABS_MODEL_ID || 'eleven_v3';
const spec = JSON.parse(fs.readFileSync('scripts/showcase-narration.json', 'utf8'));
const outDir = 'scripts/out/showcase-narration';
fs.mkdirSync(outDir, { recursive: true });

let total = 0, used = 0;
for (const v of spec.videos) {
  for (const [i, l] of v.lines.entries()) {
    const out = path.join(outDir, `${v.file}__${String(i).padStart(2, '0')}.mp3`);
    total += l.text.length;
    if (dry) { console.log(`${v.voice.padEnd(6)} ${l.text.length.toString().padStart(4)}  ${path.basename(out)}`); continue; }
    if (fs.existsSync(out) && !args.has('--force')) { console.log('skip  ', out); continue; }
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voiceId}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: l.text, model_id: model }),
    });
    if (!r.ok) { console.error('FAILED', out, r.status, (await r.text()).slice(0, 300)); process.exit(1); }
    fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
    used += l.text.length;
    console.log('wrote ', out, `(${l.text.length} chars)`);
  }
}
console.log(dry ? `Total ${total} chars` : `Done. ${used} characters used this run (model ${model}).`);
