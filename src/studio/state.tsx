import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { AvatarConfig, FormatId, HostId } from '../types';
import { provider, APP_MODE } from '../services/provider';
import { FORMAT_ORDER } from '../services/examples';
import { newHistory, pushVersion, undo as undoH, redo as redoH, useVersion, currentVersion, type ImageHistory, type ImageVersion } from '../live/history';
import { describeRecord, newSeed, type Fields, type ImageKind } from '../live/promptRecord';
import { DEFAULT_DECK, type Deck, type Slide } from '../live/slides';

// 'slideshow' is a Live-only step: Demo's STEPS list never includes it, so Demo never shows it.
export type StepId = 'format' | 'avatar' | 'voice' | 'preview' | 'slideshow' | 'export' | 'integrations';
export const STEPS: { id: StepId; label: string }[] = [
  { id: 'format', label: 'Format' }, { id: 'avatar', label: 'Avatar' }, { id: 'voice', label: 'Voice' },
  { id: 'preview', label: 'Preview' }, { id: 'export', label: 'Export' }, { id: 'integrations', label: 'Integrations' },
];

interface State {
  step: StepId; format: FormatId; host: HostId;
  avatars: Record<FormatId, AvatarConfig>;
  portrait: string | null;     // chosen portrait URL (preloaded or generated)
  voiceId: string | null;      // an ElevenLabs voice picked in the Voice step; null = the host's own voice
  backdrop: string | null;     // chosen backdrop URL; null = the format's example backdrop
  walkthrough: boolean;
  sceneFields: Partial<Fields> | null; // Live mode: structured fields from a Starter idea; cleared as soon as the scene text is edited
  sceneDraft: string;          // Live mode: the scene description text box (filled by Starter ideas)
  script: string;              // Live mode: the script written in the Voice step; the Preview plays it
  backdropPrompt: string | null; // Live mode: the scene description when `backdrop` is an AI-generated scene
  customized: boolean;         // Live mode: the user has changed the customizer avatar (until then no stock face is shown)
  squareMode: SquareMode;      // Live mode: what the small square in the frame shows
  squareUrl: string | null;    // Live mode: a separately generated avatar for the small square
  images: Record<ImageKind, ImageHistory | null>; // Live mode: version history of the generated portrait and scene
  anchor: string | null;       // Live mode: the uploaded anchor photo (shrunk JPEG data URL); never persisted
  anchorOn: boolean;           // Live mode: use the anchor photo in new generations
  deck: Deck;                  // Live mode: slideshow look (locked style, seed, person in every slide)
  slides: Slide[];             // Live mode: the slideshow
}
export type SquareMode = 'mine' | 'other' | 'none';
export type Action =
  | { t: 'step'; step: StepId } | { t: 'format'; format: FormatId } | { t: 'host'; host: HostId }
  | { t: 'avatar'; config: AvatarConfig } | { t: 'portrait'; url: string | null } | { t: 'backdrop'; url: string | null; prompt?: string } | { t: 'voice'; id: string | null } | { t: 'walkthrough'; open: boolean } | { t: 'script'; text: string } | { t: 'sceneDraft'; text: string; fields?: Partial<Fields> }
  | { t: 'square'; mode: SquareMode; url?: string | null }
  | { t: 'imgGen'; kind: ImageKind; version: ImageVersion } | { t: 'imgEdit'; kind: ImageKind; version: ImageVersion }
  | { t: 'imgUndo'; kind: ImageKind } | { t: 'imgRedo'; kind: ImageKind } | { t: 'imgUse'; kind: ImageKind; index: number }
  | { t: 'anchor'; url: string | null } | { t: 'anchorOn'; on: boolean }
  | { t: 'deck'; patch: Partial<Deck> } | { t: 'slides'; slides: Slide[] };

/** Live mode has ONE avatar for every format; Demo keeps its per-format examples. */
export function makeInitial(live: boolean): State {
  const avatars = Object.fromEntries(
    FORMAT_ORDER.map((f) => [f, structuredClone(provider.getExample(live ? FORMAT_ORDER[0] : f).avatar)]),
  ) as Record<FormatId, AvatarConfig>;
  return { step: 'format', format: 'tiktok', host: 'mesa', avatars, portrait: null, voiceId: null, backdrop: null, walkthrough: true, script: '', sceneDraft: '', sceneFields: null, backdropPrompt: null, customized: false, squareMode: 'mine', squareUrl: null, images: { portrait: null, scene: null },
    anchor: null, anchorOn: false, deck: { ...DEFAULT_DECK, seed: newSeed() }, slides: [] };
}

/** Applies a history change and keeps the in-use portrait/scene in step with the current version. */
function withHistory(s: State, kind: ImageKind, h: ImageHistory): State {
  const cur = currentVersion(h);
  const images = { ...s.images, [kind]: h };
  return kind === 'portrait'
    ? { ...s, images, portrait: cur.url }
    : { ...s, images, backdrop: cur.url, backdropPrompt: describeRecord('scene', cur.record) || 'AI scene' };
}

export function makeReducer(live: boolean) {
  return function reducer(s: State, a: Action): State {
  switch (a.t) {
    case 'step': return { ...s, step: a.step };
    // Live: the user's avatar survives format and narrator-voice changes. Demo: the portrait follows the example host.
    case 'format': return { ...s, format: a.format, portrait: live ? s.portrait : null };
    case 'host': return { ...s, host: a.host, portrait: live ? s.portrait : null, voiceId: null };
    case 'avatar': {
      if (!live) return { ...s, avatars: { ...s.avatars, [s.format]: a.config } };
      return { ...s, customized: true, avatars: Object.fromEntries(FORMAT_ORDER.map((f) => [f, a.config])) as Record<FormatId, AvatarConfig> };
    }
    case 'square': return { ...s, squareMode: a.mode, squareUrl: a.url === undefined ? s.squareUrl : a.url };
    case 'imgGen': return withHistory(s, a.kind, newHistory(a.version));
    case 'imgEdit': { const h = s.images[a.kind]; return withHistory(s, a.kind, h ? pushVersion(h, a.version) : newHistory(a.version)); }
    case 'imgUndo': { const h = s.images[a.kind]; return h ? withHistory(s, a.kind, undoH(h)) : s; }
    case 'imgRedo': { const h = s.images[a.kind]; return h ? withHistory(s, a.kind, redoH(h)) : s; }
    case 'imgUse': { const h = s.images[a.kind]; return h ? withHistory(s, a.kind, useVersion(h, a.index)) : s; }
    case 'portrait': return { ...s, portrait: a.url };
    case 'backdrop': return { ...s, backdrop: a.url, backdropPrompt: a.url ? a.prompt ?? null : null };
    case 'voice': return { ...s, voiceId: a.id };
    case 'walkthrough': return { ...s, walkthrough: a.open };
    case 'sceneDraft': return s.sceneDraft === a.text && !a.fields === !s.sceneFields ? s : { ...s, sceneDraft: a.text, sceneFields: a.fields ?? null };
    case 'script': return s.script === a.text ? s : { ...s, script: a.text };
    // Setting a photo turns it on; removing it turns it off. Toggling only changes whether new generations use it.
    case 'anchor': return { ...s, anchor: a.url, anchorOn: !!a.url };
    case 'anchorOn': return { ...s, anchorOn: a.on && !!s.anchor };
    case 'deck': return { ...s, deck: { ...s.deck, ...a.patch } };
    case 'slides': return { ...s, slides: a.slides };
  }
  };
}

const initial = makeInitial(APP_MODE === 'live');
const reducer = makeReducer(APP_MODE === 'live');

const Ctx = createContext<{ s: State; d: React.Dispatch<Action> } | null>(null);
export function StudioProvider({ children }: { children: ReactNode }) {
  const [s, d] = useReducer(reducer, initial);
  const v = useMemo(() => ({ s, d }), [s]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export function useStudio() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStudio outside provider');
  return c;
}
