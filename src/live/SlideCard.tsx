import { useEffect, useState } from 'react';
import { Button } from '../studio/Media';
import { BlanksForm } from './BlanksForm';
import { parseText, type Fields } from './promptRecord';
import { LIMITS, MAX_SLIDE_MS, MIN_SLIDE_MS, type Slide } from './slides';

/** A seconds box that only applies its value when you leave it, so typing "1" on the way to "12" is not clamped to the minimum. */
function SecondsField({ ms, onCommit, label }: { ms: number; onCommit: (ms: number) => void; label: string }) {
  const [text, setText] = useState((ms / 1000).toFixed(1));
  useEffect(() => { setText((ms / 1000).toFixed(1)); }, [ms]);
  const commit = () => {
    const v = parseFloat(text);
    if (!Number.isFinite(v)) { setText((ms / 1000).toFixed(1)); return; }
    onCommit(Math.min(MAX_SLIDE_MS, Math.max(MIN_SLIDE_MS, Math.round(v * 1000))));
  };
  return (
    <label className="text-[11px] text-ink-400 flex flex-col gap-0.5 w-24">
      {label}
      <span className="flex items-center gap-1">
        <input value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} inputMode="decimal"
          className="w-14 bg-ink-800 border border-ink-600 rounded px-2 py-1 text-xs text-ink-50" aria-label={label} />
        <span className="text-xs text-ink-400">s</span>
      </span>
    </label>
  );
}

function MiniButton({ onClick, disabled, label, children }: { onClick: () => void; disabled?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label}
      className="px-2.5 py-1 rounded-md text-xs font-semibold bg-ink-700 text-ink-50 hover:bg-ink-600 border border-ink-600 disabled:opacity-40 disabled:cursor-not-allowed">{children}</button>
  );
}

export interface SlideCardProps {
  slide: Slide; index: number; total: number; busy: boolean; voiceBusy: boolean; error: string | null;
  anchoredWith: string[]; lookDefault: string; onFields: (f: Partial<Fields> | null) => void;
  onPatch: (patch: Partial<Slide>) => void; onMove: (dir: -1 | 1) => void; onDelete: () => void;
  onImage: () => void; onVoice: () => void;
  geminiOn?: boolean; videoBusy?: boolean; videoUrl?: string | null; onVideo?: () => void;
}

/** One slide in the builder: its picture, caption, narration, scene description and timing. */
export function SlideCard({ slide, index, total, busy, voiceBusy, error, anchoredWith, lookDefault, onFields, onPatch, onMove, onDelete, onImage, onVoice, geminiOn, videoBusy, videoUrl, onVideo }: SlideCardProps) {
  const n = index + 1;
  return (
    <li className="rounded-lg border border-ink-700 bg-ink-800 p-3 flex flex-col sm:flex-row gap-3" data-testid={`slide-card-${n}`}>
      <div className="sm:w-52 shrink-0 flex flex-col gap-2">
        {slide.image
          ? <img src={slide.image} alt={`Slide ${n} picture`} className="w-full aspect-video object-cover rounded-md border border-ink-700" />
          : <div className="w-full aspect-video rounded-md border border-dashed border-ink-600 flex items-center justify-center text-xs text-ink-400 text-center p-2">{busy ? 'Generating...' : 'No picture yet'}</div>}
        <Button onClick={onImage} disabled={busy || !(slide.fields || slide.scene.trim())}>{busy ? 'Generating...' : slide.image ? 'New picture' : 'Generate picture'}</Button>
        {geminiOn && slide.image && onVideo && (
          <Button onClick={onVideo} disabled={!!videoBusy} data-testid={`slide-video-btn-${n}`}>
            {videoBusy ? 'Making AI video...' : videoUrl ? 'Remake AI video' : 'AI video clip'}
          </Button>
        )}
        {videoUrl && (
          <div className="flex flex-col gap-1" data-testid={`slide-video-player-${n}`}>
            <video src={videoUrl} controls className="w-full aspect-video rounded-md border border-ink-700 bg-ink-950" />
            <a href={videoUrl} download={`slide-${n}-ai-video.mp4`} className="text-[11px] underline text-gold-300">Download AI clip (.mp4)</a>
          </div>
        )}
        {anchoredWith.length > 0 && <span className="text-[10px] text-gold-300" data-testid={`slide-anchors-${n}`}>One generation from your {anchoredWith.join(' + ')} photo{anchoredWith.length > 1 ? 's' : ''}</span>}
      </div>

      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-gold-300">Slide {n} of {total}</span>
          <span className="flex gap-1">
            <MiniButton onClick={() => onMove(-1)} disabled={index === 0} label={`Move slide ${n} up`}>Up</MiniButton>
            <MiniButton onClick={() => onMove(1)} disabled={index === total - 1} label={`Move slide ${n} down`}>Down</MiniButton>
            <MiniButton onClick={onDelete} label={`Delete slide ${n}`}>Delete</MiniButton>
          </span>
        </div>
        <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">On-screen caption ({slide.caption.length}/{LIMITS.caption})
          <input value={slide.caption} maxLength={LIMITS.caption} onChange={(e) => onPatch({ caption: e.target.value })}
            className="bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" />
        </label>
        <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">Narration ({slide.narration.length}/{LIMITS.narration})
          <textarea value={slide.narration} rows={2} maxLength={LIMITS.narration} spellCheck lang="en-US"
            onChange={(e) => onPatch({ narration: e.target.value, audio: null, audioMs: null })}
            className="bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" />
        </label>
        {slide.fields ? (
          <details className="rounded-md border border-ink-700 bg-ink-900 p-2" data-testid={`slide-blanks-${n}`}>
            <summary className="text-[11px] text-gold-300 cursor-pointer">Picture: fill in the blanks (who, doing what, where, light, look, camera, mood)</summary>
            <p className="text-[11px] text-ink-400 mt-1">{slide.scene}</p>
            <div className="mt-2"><BlanksForm value={slide.fields} onChange={(f) => onFields(f)} idPrefix={`slide${n}`} defaults={{ style: lookDefault }} /></div>
            <button className="text-[11px] underline text-ink-200 mt-2" onClick={() => onFields(null)}>Back to plain words</button>
          </details>
        ) : (
          <label className="text-[11px] text-ink-400 flex flex-col gap-0.5">Picture ({slide.scene.length}/{LIMITS.scene})
            <textarea value={slide.scene} rows={2} maxLength={LIMITS.scene} spellCheck lang="en-US" onChange={(e) => onPatch({ scene: e.target.value })}
              placeholder="What is in the picture? People, place, light, mood."
              className="bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm text-ink-50" />
            <button className="self-start text-[11px] underline text-ink-200 mt-0.5" onClick={() => onFields(parseText('scene', slide.scene).fields)} disabled={!slide.scene.trim()}>Break it into blanks</button>
          </label>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <SecondsField ms={slide.durationMs} onCommit={(ms) => onPatch({ durationMs: ms })} label="Time on screen" />
          <Button onClick={onVoice} disabled={voiceBusy || !slide.narration.trim()}>{voiceBusy ? 'Making voice...' : slide.audio ? 'Remake narration' : 'Make narration'}</Button>
          {slide.audio && <span className="text-xs text-ok" data-testid={`audio-ready-${n}`}>Narration ready{slide.audioMs ? ` (${(slide.audioMs / 1000).toFixed(1)} s)` : ''}</span>}
        </div>
        {error && <p role="alert" className="text-xs text-warn">{error}</p>}
      </div>
    </li>
  );
}
