import { renderRecipe, type SoundId, sounds, type ThemeName } from '../sound-engine';

const BUCKETS = 56;
const cache = new Map<string, Promise<string>>();
const CACHE_LIMIT = 400;

function toPath(samples: Float32Array): string {
  const size = samples.length / BUCKETS;
  const peaks = Array.from({ length: BUCKETS }, (_, i) => {
    let max = 0;
    for (let j = Math.floor(i * size); j < (i + 1) * size; j++) max = Math.max(max, Math.abs(samples[j] ?? 0));
    return max;
  });
  const top = Math.max(...peaks, 1e-6);
  return peaks
    .map((peak, i) => {
      const height = Math.max(0.6, (peak / top) * 15);
      return `M${i * 2 + 1} ${(16 - height).toFixed(1)}V${(16 + height).toFixed(1)}`;
    })
    .join('');
}

export const WAVEFORM_VIEWBOX = `0 0 ${BUCKETS * 2} 32`;

/** 現在の微調整を反映した波形を、SVG パスとして返す */
export function waveformPath(sound: SoundId, theme: ThemeName): Promise<string> {
  // 音量は見た目に影響しない（波形は正規化して描く）ので、常に 1 として扱う
  const { pitch, decay, cutoff } = sounds.getTweak(sound, theme);
  const key = [theme, sound, pitch, decay, cutoff].join('/');
  let path = cache.get(key);
  if (!path) {
    path = renderRecipe({ ...sounds.resolve(sound, theme), gain: 1 }).then((buffer) => toPath(buffer.getChannelData(0)));
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, path);
  }
  return path;
}
