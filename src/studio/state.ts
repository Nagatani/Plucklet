import { type SoundId, sounds } from '../sound-engine';

const STORAGE_KEY = 'plucklet-studio';

let selected: SoundId = 'buttonPrimary';
const listeners = new Set<() => void>();

export const getSelected = (): SoundId => selected;

export function select(sound: SoundId): void {
  if (sound === selected) return;
  selected = sound;
  for (const listener of listeners) listener();
}

export const onSelect = (listener: () => void): void => {
  listeners.add(listener);
};

/** 前回のテーマ・微調整・音量を復元し、以後の変更を保存する */
export function persistSettings(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { volume?: unknown; preset?: unknown } | null;
    if (saved) {
      sounds.importPreset(saved.preset);
      if (typeof saved.volume === 'number') sounds.setVolume(saved.volume);
    }
  } catch {
    // 壊れた保存データや localStorage 無効時は既定値で始める
  }
  let timer = 0;
  sounds.on('change', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ volume: sounds.volume, preset: sounds.exportPreset() }));
      } catch {
        // 保存できなくても操作は続けられる
      }
    }, 300);
  });
}
