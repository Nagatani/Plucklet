import type { SoundId } from '../catalog';
import type { Layer, NoiseLayer, Recipe, ToneLayer } from '../types';

// Organic: 物体ごとの倍音比をサイン波で重ねるモーダル合成。G メジャーペンタトニック。

const G3 = 196;
const D4 = 293.66;
const E4 = 329.63;
const G4 = 392;
const A4 = 440;
const B4 = 493.88;
const D5 = 587.33;
const E5 = 659.26;
const G5 = 783.99;
const A5 = 880;
const B5 = 987.77;
const D6 = 1174.66;

const partial = (freq: number, at: number, gain: number, decay: number): ToneLayer => ({
  wave: 'sine',
  freq,
  at,
  gain,
  attack: 0.002,
  decay,
});

/** バチや指が当たる瞬間のこすれ */
const knock = (freq: number, gain: number, decay = 0.015, at = 0): NoiseLayer => ({
  wave: 'noise',
  at,
  gain,
  attack: 0.002,
  decay,
  filter: { type: 'bandpass', freq, q: 1.8 },
});

/** マリンバ（1 : 3.93 : 9.2） */
const marimba = (freq: number, at: number, gain: number, decay: number): Layer[] => [
  partial(freq, at, gain, decay),
  partial(freq * 3.93, at, gain * 0.22, decay * 0.3),
  partial(freq * 9.2, at, gain * 0.05, decay * 0.1),
  knock(freq * 2.5, gain * 0.18, 0.012, at),
];

/** 竹・木片（1 : 2.57 : 4.9） */
const wood = (freq: number, at: number, gain: number, decay: number): Layer[] => [
  partial(freq, at, gain, decay),
  partial(freq * 2.57, at, gain * 0.42, decay * 0.55),
  partial(freq * 4.9, at, gain * 0.16, decay * 0.3),
  knock(freq * 3.2, gain * 0.45, 0.014, at),
];

/** 水滴。気泡が縮むにつれて共鳴が上がる */
const droplet = (from: number, to: number, at: number, gain: number, decay: number): Layer[] => [
  { ...partial(from, at, gain, decay), freqEnd: to, attack: 0.003 },
  { ...partial(from * 1.9, at, gain * 0.12, decay * 0.5), freqEnd: to * 1.9 },
];

/** 葉や布がこすれる音 */
const rustle = (from: number, to: number, gain: number, attack: number, decay: number, at = 0): NoiseLayer => ({
  wave: 'noise',
  at,
  gain,
  attack,
  decay,
  filter: { type: 'bandpass', freq: from, freqEnd: to, q: 0.8 },
});

export const organic: Record<SoundId, Recipe> = {
  buttonPrimary: { cutoff: 6000, layers: wood(520, 0, 0.5, 0.08) },
  buttonSecondary: { cutoff: 4500, layers: wood(390, 0, 0.5, 0.065) },
  softTap: { cutoff: 1800, jitter: 0.03, layers: [partial(310, 0, 0.5, 0.06), knock(700, 0.2, 0.02)] },
  mechKey: { cutoff: 6500, jitter: 0.04, layers: [...wood(860, 0, 0.4, 0.035), ...wood(610, 0.042, 0.16, 0.03)] },

  toggleOn: { cutoff: 6000, layers: [...wood(G4, 0, 0.35, 0.06), ...marimba(D5, 0.06, 0.45, 0.17)] },
  toggleOff: { cutoff: 4500, layers: [...wood(D5, 0, 0.35, 0.05), ...marimba(G4, 0.06, 0.45, 0.16)] },
  checkboxOn: { cutoff: 6000, layers: [...wood(680, 0, 0.3, 0.04), ...droplet(620, 1250, 0.025, 0.4, 0.08)] },
  checkboxOff: { cutoff: 4000, layers: [...wood(560, 0, 0.42, 0.05), ...droplet(760, 480, 0.02, 0.22, 0.06)] },
  tabSwitch: { cutoff: 5500, layers: [...wood(620, 0, 0.42, 0.045), ...wood(830, 0.028, 0.22, 0.045)] },

  success: { cutoff: 6500, layers: [...marimba(G4, 0, 0.4, 0.26), ...marimba(D5, 0.095, 0.45, 0.42)] },
  complete: {
    cutoff: 7000,
    layers: [
      ...marimba(G4, 0, 0.36, 0.5),
      ...marimba(B4, 0.085, 0.36, 0.5),
      ...marimba(D5, 0.17, 0.38, 0.55),
      ...marimba(G5, 0.265, 0.44, 0.8),
      ...marimba(G3, 0.265, 0.3, 0.8),
      ...marimba(B5, 0.35, 0.14, 0.6),
    ],
  },
  warning: { cutoff: 4500, layers: [...wood(A4, 0, 0.45, 0.13), ...wood(A4, 0.15, 0.45, 0.2)] },
  error: {
    cutoff: 1800,
    layers: [...marimba(185, 0, 0.45, 0.18), ...marimba(138.59, 0.125, 0.55, 0.32), knock(320, 0.2, 0.03, 0.125)],
  },

  message: { cutoff: 6000, layers: [...droplet(520, 980, 0, 0.42, 0.11), ...droplet(720, 1420, 0.11, 0.42, 0.17)] },
  mention: { cutoff: 7000, layers: [...marimba(A5, 0, 0.38, 0.2), ...marimba(D6, 0.09, 0.42, 0.36), ...droplet(900, 1700, 0.09, 0.12, 0.12)] },
  reminder: {
    cutoff: 6000,
    layers: [...marimba(E5, 0, 0.42, 0.36), ...marimba(G5, 0.16, 0.38, 0.4), ...marimba(E5, 0.4, 0.3, 0.36), ...marimba(G5, 0.56, 0.27, 0.5)],
  },
  badge: { cutoff: 6500, layers: droplet(850, 1650, 0, 0.45, 0.12) },

  popupOpen: { cutoff: 5000, layers: [...droplet(330, 780, 0, 0.45, 0.12), ...marimba(D5, 0.055, 0.2, 0.14)] },
  popupClose: { cutoff: 4000, layers: [...droplet(700, 310, 0, 0.45, 0.1), ...wood(310, 0.06, 0.2, 0.05)] },
  drawerOpen: { cutoff: 4500, layers: [rustle(600, 2200, 0.42, 0.06, 0.13), ...wood(E4, 0.12, 0.28, 0.08)] },
  drawerClose: { cutoff: 3500, layers: [rustle(2000, 500, 0.42, 0.035, 0.13), ...wood(230, 0.12, 0.4, 0.08)] },
  swipe: { cutoff: 5500, layers: [rustle(1300, 3400, 0.5, 0.03, 0.09), rustle(2600, 3800, 0.18, 0.015, 0.05, 0.06)] },

  pickup: { cutoff: 5000, layers: [...droplet(400, 720, 0, 0.4, 0.07), knock(1500, 0.18)] },
  drop: { cutoff: 3000, layers: [...wood(215, 0, 0.55, 0.11), knock(600, 0.3, 0.025)] },
  snap: { cutoff: 7000, layers: [...wood(980, 0, 0.42, 0.035), ...wood(1310, 0.022, 0.25, 0.04)] },
  trash: {
    cutoff: 4000,
    layers: [rustle(2600, 700, 0.42, 0.012, 0.1), rustle(1800, 500, 0.35, 0.02, 0.12, 0.08), ...wood(165, 0.17, 0.5, 0.12)],
  },

  hover: { cutoff: 3500, jitter: 0.03, layers: [partial(B5, 0, 0.45, 0.035), knock(2200, 0.06, 0.01)] },
  typing: { cutoff: 5000, jitter: 0.08, layers: wood(740, 0, 0.4, 0.028) },
  copy: { cutoff: 6000, layers: [...wood(G5, 0, 0.36, 0.05), ...wood(D6, 0.075, 0.38, 0.08)] },
  loaded: { cutoff: 6500, layers: [...marimba(D4, 0, 0.34, 0.26), ...marimba(A4, 0.095, 0.36, 0.3), ...marimba(E5, 0.19, 0.42, 0.5)] },
  undo: { cutoff: 4500, layers: [...marimba(E5, 0, 0.36, 0.1), ...marimba(B4, 0.065, 0.42, 0.16)] },
};
