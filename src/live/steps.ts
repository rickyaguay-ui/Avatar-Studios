// Live mode's step list: Demo's STEPS plus the Slideshow step after Preview. Demo keeps using STEPS unchanged.
import { STEPS, type StepId } from '../studio/state';

export const LIVE_STEPS: { id: StepId; label: string }[] = [
  ...STEPS.slice(0, STEPS.findIndex((s) => s.id === 'preview') + 1),
  { id: 'slideshow', label: 'Slideshow' },
  ...STEPS.slice(STEPS.findIndex((s) => s.id === 'preview') + 1),
];
