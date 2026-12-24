import { SOUND_IDS, type SoundId, type ThemeName } from '../sound-engine';

export const THEME_META: Record<ThemeName, { label: string; accent: string; note: string }> = {
  modern: { label: 'Modern', accent: '#8ab4ff', note: '丸いサイン波と浅い FM' },
  organic: { label: 'Organic', accent: '#e6ad72', note: '木・竹・水滴の倍音' },
  retro: { label: 'Retro 8-bit', accent: '#a3d65c', note: 'パルス波と高速アルペジオ' },
  cyberpunk: { label: 'Cyberpunk', accent: '#ff6fae', note: '金属的な FM とフィルタスイープ' },
};

/** 並び順どおりに割り当てる試聴キー。M はミュートに使うので含めない */
const KEYS = '1234567890qwertyuiopasdfghjklzxcvbn';

export const KEY_OF = Object.fromEntries(SOUND_IDS.map((id, i) => [id, KEYS[i]])) as Record<SoundId, string>;
export const SOUND_OF_KEY = new Map(SOUND_IDS.map((id, i) => [KEYS[i], id]));

export const formatHz = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`);
export const formatMs = (seconds: number): string =>
  seconds >= 1 ? `${seconds.toFixed(2)} s` : `${Math.round(seconds * 1000)} ms`;
