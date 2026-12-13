import { GRID_SIZE } from '../utils/presets';

export const CUTS = [
  0, 1, 2, 4, 6, 9, 12, 15, 19, 23, 28, 33, 39, 46, 53, 60, 68, 78, 87, 98,
  108, 120, 132, 145, 159, 174, 189, 205, 222, 240, 254,
];

export interface CutStage {
  c: number;
  cols: number;
  rows: number;
}

export const STAGES: CutStage[] = CUTS.map((c) => {
  const t = c + 2;
  const cols = Math.min(GRID_SIZE, Math.ceil(t / 2));
  const rows = Math.min(GRID_SIZE, t - cols);
  return { c, cols, rows };
});

export const NUM_CUT_STAGES = STAGES.length - 1; // 30
export const T0 = 0.65;
export const TS = 0.36;
export const REVEAL_DUR = 1.2;
export const HOLD_DUR = 2.6;
export const SLIDE_DURATION = T0 + NUM_CUT_STAGES * TS + REVEAL_DUR + HOLD_DUR; // 15.25s

export interface SlideEval {
  k: number;
  kPrev: number;
  local: number;
  r: number;
  e: number;
  kAssign: number;
  gs: number;
  hs: number;
  re: number;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function evaluateSlideTime(u: number): SlideEval {
  let k = 0;
  let local = 1;
  let r = 0;

  if (u < T0) {
    k = 0;
  } else if (u < T0 + NUM_CUT_STAGES * TS) {
    const x = (u - T0) / TS;
    k = Math.floor(x) + 1;
    local = x - (k - 1);
  } else {
    k = NUM_CUT_STAGES;
    local = 1;
    r = clamp((u - (T0 + NUM_CUT_STAGES * TS)) / REVEAL_DUR, 0, 1);
  }

  const kPrev = Math.max(0, k - 1);
  const e = k === 0 ? 1 : easeOut(clamp((local - 0.3) / 0.5, 0, 1));
  const kAssign = k === 0 || local >= 0.3 ? k : kPrev;
  const re = easeIO(r);

  return {
    k,
    kPrev,
    local,
    r,
    e,
    kAssign,
    gs: 1 - re,
    hs: 1 - 0.62 * re,
    re,
  };
}

export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
