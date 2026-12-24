import type { SoundId } from '../catalog';
import type { Echo, NoiseLayer, Recipe, ToneLayer } from '../types';

// Cyberpunk: 非整数比の FM と、レゾナンスの強いフィルタスイープ。E マイナー系。

const E2 = 82.41;
const B2 = 123.47;
const E3 = 164.81;
const G3 = 196;
const B3 = 246.94;
const E4 = 329.63;
const G4 = 392;
const B4 = 493.88;
const D5 = 587.33;
const E5 = 659.26;
const FS5 = 739.99;
const G5 = 783.99;
const B5 = 987.77;
const E6 = 1318.51;

/** 金属的な FM。指数が急減衰するので、頭だけ鋭く後は澄む */
const metal = (freq: number, ratio: number, index: number, gain: number, decay: number, at = 0): ToneLayer => ({
  wave: 'sine',
  freq,
  at,
  gain,
  decay,
  fm: { ratio, index, indexEnd: 0.05, decay: decay * 0.6 },
});

/** レゾナンスの効いたローパスを滑らせるノコギリ波 */
const acid = (
  freq: number,
  from: number,
  to: number,
  gain: number,
  decay: number,
  { at = 0, q = 9, attack = 0.002, freqEnd }: { at?: number; q?: number; attack?: number; freqEnd?: number } = {},
): ToneLayer => ({
  wave: 'sawtooth',
  freq,
  ...(freqEnd !== undefined && { freqEnd }),
  at,
  gain,
  attack,
  decay,
  filter: { type: 'lowpass', freq: from, freqEnd: to, q },
});

/** 放電のような極短ノイズ */
const spark = (freq: number, gain: number, decay = 0.012, at = 0): NoiseLayer => ({
  wave: 'noise',
  at,
  gain,
  decay,
  filter: { type: 'bandpass', freq, q: 5 },
});

const beam = (from: number, to: number, gain: number, attack: number, decay: number, at = 0): NoiseLayer => ({
  wave: 'noise',
  at,
  gain,
  attack,
  decay,
  filter: { type: 'bandpass', freq: from, freqEnd: to, q: 6 },
});

const TIGHT: Echo = { time: 0.06, count: 2, gain: 0.3 };
const WIDE: Echo = { time: 0.11, count: 3, gain: 0.35 };

export const cyberpunk: Record<SoundId, Recipe> = {
  buttonPrimary: { cutoff: 10000, layers: [metal(620, 1.41, 4, 0.4, 0.06), spark(5200, 0.5), acid(E3, 3200, 300, 0.2, 0.06)] },
  buttonSecondary: { cutoff: 8000, layers: [metal(440, 1.41, 3, 0.4, 0.045), spark(3800, 0.35)] },
  softTap: { cutoff: 4000, jitter: 0.02, layers: [metal(360, 2.1, 1.6, 0.45, 0.045)] },
  mechKey: { cutoff: 11000, jitter: 0.03, layers: [spark(4600, 0.8, 0.01), metal(210, 3.7, 6, 0.35, 0.035), spark(3000, 0.4, 0.014, 0.036)] },

  toggleOn: { cutoff: 10000, layers: [acid(E3, 400, 5200, 0.25, 0.09), metal(E5, 2.76, 3, 0.38, 0.13, 0.055)], echo: TIGHT },
  toggleOff: { cutoff: 7000, layers: [acid(E3, 4600, 260, 0.35, 0.12), metal(B3, 2.76, 3, 0.35, 0.09, 0.03)] },
  checkboxOn: { cutoff: 10000, layers: [spark(5000, 0.4), metal(B5, 1.5, 2.5, 0.4, 0.075, 0.012)] },
  checkboxOff: { cutoff: 7000, layers: [spark(2800, 0.35), metal(E5, 1.41, 2.5, 0.4, 0.05), acid(B2, 1800, 260, 0.2, 0.05)] },
  tabSwitch: { cutoff: 9000, layers: [acid(E4, 900, 4200, 0.3, 0.05, { q: 11 }), spark(4400, 0.3)] },

  success: { cutoff: 10000, layers: [metal(B4, 2, 3, 0.36, 0.14), metal(E5, 2, 3.5, 0.42, 0.3, 0.08), acid(E3, 500, 3600, 0.14, 0.2, { at: 0.08 })], echo: TIGHT },
  complete: {
    cutoff: 11000,
    layers: [
      acid(E2, 180, 3800, 0.34, 0.75, { q: 10, attack: 0.06 }),
      metal(E4, 2, 3, 0.26, 0.4, 0.08),
      metal(B4, 2, 3, 0.26, 0.4, 0.15),
      metal(E5, 2, 3.5, 0.3, 0.6, 0.23),
      metal(FS5, 2, 2.5, 0.2, 0.6, 0.23),
      metal(B5, 2.76, 2, 0.18, 0.6, 0.31),
      beam(700, 6000, 0.14, 0.16, 0.25),
    ],
    echo: WIDE,
  },
  warning: {
    cutoff: 7500,
    layers: [acid(G4, 3600, 900, 0.34, 0.12, { q: 8 }), metal(G5, 1.41, 3, 0.2, 0.1), acid(G4, 3600, 900, 0.34, 0.18, { at: 0.15, q: 8 }), metal(G5, 1.41, 3, 0.2, 0.15, 0.15)],
  },
  error: {
    cutoff: 2800,
    layers: [acid(B2, 1500, 220, 0.4, 0.16, { q: 6 }), acid(E2, 1200, 130, 0.5, 0.3, { at: 0.12, q: 6 }), metal(E2 * 2, 1.06, 2.5, 0.3, 0.28, 0.12)],
  },

  message: { cutoff: 7000, layers: [metal(E5, 2.01, 2, 0.36, 0.1), metal(B5, 2.01, 1.6, 0.4, 0.22, 0.09)], echo: TIGHT },
  mention: { cutoff: 8000, layers: [metal(B5, 1.41, 2, 0.36, 0.09), metal(E6, 1.41, 1.6, 0.4, 0.26, 0.08), beam(1200, 4500, 0.2, 0.03, 0.12)], echo: TIGHT },
  reminder: {
    cutoff: 7000,
    layers: [metal(D5, 1.41, 2.5, 0.38, 0.26), metal(G5, 1.41, 2.5, 0.34, 0.3, 0.13), metal(D5, 1.41, 2.5, 0.3, 0.26, 0.38), metal(G5, 1.41, 2.5, 0.27, 0.36, 0.51)],
    echo: { time: 0.075, count: 2, gain: 0.25 },
  },
  badge: { cutoff: 8000, layers: [metal(E6, 1.41, 1.5, 0.4, 0.12), spark(4800, 0.15)], echo: TIGHT },

  popupOpen: { cutoff: 10000, layers: [acid(E3, 300, 6000, 0.36, 0.14, { q: 12, attack: 0.008, freqEnd: E4 }), beam(900, 5000, 0.25, 0.04, 0.08)] },
  popupClose: { cutoff: 8000, layers: [acid(E4, 5200, 240, 0.36, 0.13, { q: 12, freqEnd: E3 }), spark(2400, 0.2)] },
  drawerOpen: { cutoff: 9000, layers: [beam(400, 4600, 0.6, 0.07, 0.12), acid(E3, 320, 3000, 0.22, 0.19, { attack: 0.03 })] },
  drawerClose: { cutoff: 7000, layers: [beam(4200, 320, 0.6, 0.02, 0.16), acid(E2, 2200, 130, 0.35, 0.18), spark(1500, 0.3, 0.02, 0.15)] },
  swipe: { cutoff: 10000, layers: [beam(900, 7000, 0.7, 0.03, 0.1), metal(300, 1.41, 3, 0.14, 0.09)] },

  pickup: { cutoff: 9000, layers: [acid(B2, 500, 4800, 0.32, 0.08, { q: 10, freqEnd: B3 }), spark(4800, 0.3)] },
  drop: { cutoff: 5000, layers: [{ ...metal(260, 1.41, 3, 0.5, 0.12), freqEnd: 70 }, acid(E2, 1800, 160, 0.3, 0.1), spark(1800, 0.35, 0.018)] },
  snap: { cutoff: 11000, layers: [spark(5600, 0.8, 0.008), metal(1180, 1.41, 3, 0.35, 0.03, 0.004), metal(1570, 1.41, 2, 0.2, 0.04, 0.022)] },
  trash: {
    cutoff: 8000,
    layers: [{ ...metal(700, 1.41, 6, 0.35, 0.26), freqEnd: 60 }, beam(5200, 260, 0.6, 0.008, 0.24), acid(E2, 2400, 110, 0.4, 0.2, { at: 0.12 })],
  },

  hover: { cutoff: 7000, jitter: 0.02, layers: [metal(1480, 1.5, 1, 0.4, 0.025)] },
  typing: { cutoff: 9000, jitter: 0.06, layers: [spark(3600, 0.7, 0.01), metal(480, 2.76, 3, 0.25, 0.02)] },
  copy: { cutoff: 10000, layers: [spark(4200, 0.4), metal(B5, 1.41, 2, 0.32, 0.035), spark(5200, 0.35, 0.012, 0.06), metal(E6, 1.41, 2, 0.34, 0.08, 0.06)] },
  loaded: { cutoff: 10000, layers: [acid(E3, 220, 4600, 0.22, 0.3, { q: 11, attack: 0.05 }), metal(G4, 2, 3, 0.28, 0.16, 0.05), metal(B4, 2, 3, 0.3, 0.18, 0.13), metal(E5, 2, 3.5, 0.4, 0.36, 0.21)], echo: TIGHT },
  undo: { cutoff: 8000, layers: [metal(E5, 1.41, 3, 0.36, 0.06), metal(B4, 1.41, 3, 0.36, 0.07, 0.05), acid(G3, 3000, 300, 0.22, 0.13)] },
};
