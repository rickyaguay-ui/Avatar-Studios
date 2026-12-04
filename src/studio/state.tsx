import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { AvatarConfig, FormatId, HostId } from '../types';
import { provider, APP_MODE } from '../services/provider';
import { FORMAT_ORDER } from '../services/examples';
import { newHistory, pushVersion, undo as undoH, redo as redoH, useVersion, currentVersion, type ImageHistory, type ImageVersion } from '../live/history';
import { describeRecord, newSeed, type Fields, type ImageKind } from '../live/promptRecord';
import { DEFAULT_DECK, type Deck, type Slide } from '../live/slides';
import type { ShowcaseId } from '../live/showcase';
import { DEFAULT_NAMES, anyAnchor, emptyAnchors, type AnchorRole, type Anchors, type Names, type Notes } from '../live/anchors';

// 'slideshow' is a Live-only step: Demo's STEPS list never includes it, so Demo never shows it.
export type StepId = 'format' | 'avatar' | 'voice' | 'preview' | 'slideshow' | 'export' | 'integrations';
export const STEPS: { id: StepId; label: string }[] = [
  { id: 'format', label: 'Format' }, { id: 'avatar', label: 'Avatar' }, { id: 'voice', label: 'Voice' },
  { id: 'preview', label: 'Preview' }, { id: 'export', label: 'Export' }, { id: 'integrations', label: 'Integrations' },
];

export interface State {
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
  anchors: Anchors;            // Live mode: uploaded anchor photos by role (me, professor, place, extra), shrunk JPEG data URLs; never persisted
  anchorOn: boolean;           // Live mode: use the anchor photos in new generations
  anchorNotes: Notes;          // Live mode: what you say about each photo ("clean-shaven, short dark hair"); added to that photo's reference rule
  names: Names;                // Live mode: how the narration refers to you and your professor
  deck: Deck;                  // Live mode: slideshow look (locked style, seed, person in every slide)
  slides: Slide[];             // Live mode: the slideshow
  showcase: Record<ShowcaseId, Slide[]>; // Live mode: the two "My presentation" decks (professor, me), generated from the anchor photos
  showcaseSel: ShowcaseId | null;        // Live mode: which deck's card is open in My presentation
  showcaseRun: { id: ShowcaseId; done: number; total: number; label: string } | null; // Live mode: a deck is being generated now
}
export type SquareMode = 'mine' | 'other' | 'none';
export type Action =
  | { t: 'step'; step: StepId } | { t: 'format'; format: FormatId } | { t: 'host'; host: HostId }
  | { t: 'avatar'; config: AvatarConfig } | { t: 'portrait'; url: string | null } | { t: 'backdrop'; url: string | null; prompt?: string } | { t: 'voice'; id: string | null } | { t: 'walkthrough'; open: boolean } | { t: 'script'; text: string } | { t: 'sceneDraft'; text: string; fields?: Partial<Fields> }
  | { t: 'square'; mode: SquareMode; url?: string | null }
  | { t: 'imgGen'; kind: ImageKind; version: ImageVersion } | { t: 'imgEdit'; kind: ImageKind; version: ImageVersion }
  | { t: 'imgUndo'; kind: ImageKind } | { t: 'imgRedo'; kind: ImageKind } | { t: 'imgUse'; kind: ImageKind; index: number }
  | { t: 'anchor'; role: AnchorRole; url: string | null } | { t: 'anchorOn'; on: boolean } | { t: 'anchorNote'; role: AnchorRole; text: string } | { t: 'names'; patch: Partial<Names> }
  | { t: 'sceneFields'; fields: Partial<Fields> | null }
  | { t: 'deck'; patch: Partial<Deck> } | { t: 'slides'; slides: Slide[] }
  | { t: 'showcase'; id: ShowcaseId; slides: Slide[] } | { t: 'showcaseSel'; id: ShowcaseId | null } | { t: 'showcaseRun'; run: State['showcaseRun'] };

/** Live mode has ONE avatar for every format; Demo keeps its per-format examples. */
export function makeInitial(live: boolean): State {
  const avatars = Object.fromEntries(
    FORMAT_ORDER.map((f) => [f, structuredClone(provider.getExample(live ? FORMAT_ORDER[0] : f).avatar)]),
  ) as Record<FormatId, AvatarConfig>;
  return { step: 'format', format: 'tiktok', host: 'mesa', avatars, portrait: null, voiceId: null, backdrop: null, walkthrough: true, script: '', sceneDraft: '', sceneFields: null, backdropPrompt: null, customized: false, squareMode: 'mine', squareUrl: null, images: { portrait: null, scene: null },
    anchors: emptyAnchors(), anchorOn: false, anchorNotes: {}, names: { ...DEFAULT_NAMES }, deck: { ...DEFAULT_DECK, seed: newSeed() }, slides: [],
    showcase: { professor: [], me: [] }, showcaseSel: null, showcaseRun: null };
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
    // Adding a photo turns anchors on; removing the last one turns them off. Toggling only changes whether new generations use them.
    case 'anchor': { const anchors = { ...s.anchors, [a.role]: a.url }; return { ...s, anchors, anchorOn: a.url ? true : s.anchorOn && anyAnchor(anchors) }; }
    case 'anchorOn': return { ...s, anchorOn: a.on && anyAnchor(s.anchors) };
    case 'anchorNote': return { ...s, anchorNotes: { ...s.anchorNotes, [a.role]: a.text.slice(0, 120) } };
    case 'names': return { ...s, names: { ...s.names, ...a.patch } };
    case 'sceneFields': return { ...s, sceneFields: a.fields };
    case 'deck': return { ...s, deck: { ...s.deck, ...a.patch } };
    case 'slides': return { ...s, slides: a.slides };
    case 'showcase': return { ...s, showcase: { ...s.showcase, [a.id]: a.slides } };
    case 'showcaseSel': return { ...s, showcaseSel: a.id };
    case 'showcaseRun': return { ...s, showcaseRun: a.run };
  }
  };
}

const initial = makeInitial(APP_MODE === 'live');
const reducer = makeReducer(APP_MODE === 'live');

const Ctx = createContext<{ s: State; d: React.Dispatch<Action> } | null>(null);
export function StudioProvider({ children, init }: { children?: ReactNode; init?: State }) {
  const [s, d] = useReducer(reducer, init ?? initial);
  const v = useMemo(() => ({ s, d }), [s]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export function useStudio() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStudio outside provider');
  return c;
}
