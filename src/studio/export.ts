import { renderWav, SOUNDS, type SoundId, sounds } from '../sound-engine';
import { generateCode } from './codegen';
import { THEME_META } from './meta';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari はダウンロード開始前に URL を失効させると失敗するため、少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function codeFor(sound: SoundId): string {
  const { theme } = sounds;
  return generateCode(sounds.resolve(sound), {
    name: `play${capitalize(sound)}${capitalize(theme)}`,
    description: `${SOUNDS[sound].label}（${THEME_META[theme].label}）`,
  });
}

export async function saveWav(sound: SoundId): Promise<string> {
  const name = `plucklet-${sounds.theme}-${sound}.wav`;
  download(await renderWav(sounds.resolve(sound)), name);
  return name;
}

export function savePreset(): string {
  const name = 'plucklet-preset.json';
  download(new Blob([`${JSON.stringify(sounds.exportPreset(), null, 2)}\n`], { type: 'application/json' }), name);
  return name;
}
