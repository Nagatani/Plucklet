import { SOUND_IDS, type SoundId, type ThemeName } from '../sound-engine';

export const THEME_META: Record<ThemeName, { label: string; accent: string; note: string }> = {
  modern: { label: 'Modern', accent: '#8ab4ff', note: '丸いサイン波と浅い FM' },
  organic: { label: 'Organic', accent: '#e6ad72', note: '木・竹・水滴の倍音' },
  retro: { label: 'Retro 8-bit', accent: '#a3d65c', note: 'パルス波と高速アルペジオ' },
  cyberpunk: { label: 'Cyberpunk', accent: '#ff6fae', note: '金属的な FM とフィルタスイープ' },
  felt: { label: 'Felt', accent: '#d8c7ae', note: '弱音ペダルを踏んだピアノ' },
  mechanical: { label: 'Mechanical', accent: '#9fc3bd', note: 'タイプライター・錠前・小さなベル' },
  wa: { label: 'Wa', accent: '#e58a7b', note: '琴・鼓・木魚・拍子木・鈴' },
  crystal: { label: 'Crystal', accent: '#a5e3f0', note: 'グラス・風鈴・オルゴール・氷' },
  vintage: { label: 'Vintage', accent: '#d9b84a', note: '黒電話・プッシュホン・昭和の家電' },
  dream: { label: 'Dream', accent: '#c3a6f5', note: '丸いアナログシンセと、遠くへ消えるこだま' },
};

/** 並び順どおりに割り当てる試聴キー。M はミュートに使うので含めない。足りない分の音はキーを持たない */
const KEYS = '1234567890qwertyuiopasdfghjklzxcvbn';

export const KEY_OF: Partial<Record<SoundId, string>> = Object.fromEntries([...KEYS].map((key, i) => [SOUND_IDS[i], key]));
export const SOUND_OF_KEY = new Map([...KEYS].map((key, i) => [key, SOUND_IDS[i]!]));

export const formatHz = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`);
export const formatMs = (seconds: number): string =>
  seconds >= 1 ? `${seconds.toFixed(2)} s` : `${Math.round(seconds * 1000)} ms`;
