import { describe, expect, it } from 'vitest';
import { CATEGORIES, RECIPES, resolveRecipe, scheduleRecipe, SOUND_IDS, SOUNDS, THEMES } from '../src/sound-engine';
import { LEVELS } from '../src/sound-engine/levels';
import { MIN_ATTACK } from '../src/sound-engine/resolve';
import { asContext, FakeAudioContext, type FakeNode } from './fake-audio';

const all = THEMES.flatMap((theme) => SOUND_IDS.map((sound) => ({ theme, sound, recipe: RECIPES[theme][sound] })));

describe('収録音', () => {
  it('30 音以上あり、全カテゴリを網羅する', () => {
    expect(SOUND_IDS.length).toBeGreaterThanOrEqual(30);
    const used = new Set(Object.values(SOUNDS).map((sound) => sound.category));
    expect(used).toEqual(new Set(CATEGORIES.map((category) => category.id)));
  });

  it.each(all)('$theme / $sound に音量補正値がある', ({ theme, sound }) => {
    expect(LEVELS[theme][sound]).toBeGreaterThan(0);
  });
});

describe('エンベロープ', () => {
  const extremes = [
    { pitch: 1, decay: 1, cutoff: 1, volume: 1 },
    { pitch: 0.25, decay: 0.25, cutoff: 0.1, volume: 0 },
    { pitch: 4, decay: 4, cutoff: 4, volume: 2 },
  ];

  it.each(all)('$theme / $sound は 0 から始まり 0 で終わる', ({ recipe }) => {
    for (const tweak of extremes) {
      const ctx = new FakeAudioContext();
      scheduleRecipe(asContext(ctx), asContext(ctx).destination, resolveRecipe(recipe, { tweak }), 1);
      const envelopes = ctx.nodes.filter((n: FakeNode) => n.kind === 'gain' && n.gain.events.at(-1)?.type === 'linear');
      expect(envelopes).toHaveLength(resolveRecipe(recipe).layers.length);
      for (const { gain } of envelopes) {
        const [start, attack, , decay, release] = gain.events;
        expect(start).toMatchObject({ type: 'set', value: 0 });
        expect(attack!.type).toBe('linear');
        expect(attack!.time - start!.time).toBeGreaterThanOrEqual(MIN_ATTACK - 1e-9);
        expect(decay!.type).toBe('exponential');
        expect(release).toMatchObject({ type: 'linear', value: 0 });
        const times = gain.events.map((event) => event.time);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        // 音源はエンベロープが 0 になる前に止まらない
        for (const source of ctx.sources) expect(source.stopTime).toBeGreaterThan(source.startTime!);
      }
    }
  });
});

describe('アニメーションの音', () => {
  // DESIGN.md §4 の拍。Glyphlet の動きの着地や折り返しに当たる
  const beats: Partial<Record<(typeof SOUND_IDS)[number], number[]>> = {
    popIn: [0.1, 0.21],
    dropIn: [0.15, 0.32],
    bounce: [0, 0.48, 0.8],
    heartbeat: [0.1, 0.46],
    shake: [0, 1, 2, 3, 4, 5].map((i) => i * 0.083),
    jelly: [0, 0.16, 0.32, 0.48],
    flash: [0, 0.5],
    tada: [0, 0.15],
    draw: [0.72],
  };

  it.each(THEMES.flatMap((theme) => Object.entries(beats).map(([sound, times]) => ({ theme, sound, times }))))(
    '$theme / $sound は、動きの拍に合わせて鳴り始める',
    ({ theme, sound, times }) => {
      const starts = RECIPES[theme][sound as 'popIn'].layers.map((layer) => layer.at ?? 0);
      for (const time of times) expect(Math.min(...starts.map((at) => Math.abs(at - time)))).toBeLessThanOrEqual(0.0101);
    },
  );
});

describe('resolveRecipe', () => {
  const recipe = {
    cutoff: 1000,
    layers: [
      { wave: 'sine' as const, freq: 400, gain: 1, decay: 0.1, hold: 0.1, steps: [[0.05, 500]] as const },
      { wave: 'noise' as const, gain: 1, decay: 0.1, filter: { type: 'bandpass' as const, freq: 2000 } },
    ],
    echo: { time: 0.1, count: 2, gain: 0.5 },
  };

  it('微調整を倍率として適用する', () => {
    const { layers, cutoff, gain } = resolveRecipe(recipe, { tweak: { pitch: 2, decay: 0.5, cutoff: 0.5, volume: 1.5 }, level: 0.2 });
    expect(cutoff).toBe(500);
    expect(gain).toBeCloseTo(0.3);
    expect(layers[0]).toMatchObject({ freq: 800, decay: 0.05, hold: 0.05, steps: [[0.025, 1000]] });
    expect(layers[1]).toMatchObject({ filter: { freq: 2000 } }); // ピッチ 2 倍 × カットオフ 0.5 倍
  });

  it('エコーを減衰する複製として展開する', () => {
    const { layers } = resolveRecipe(recipe);
    expect(layers).toHaveLength(6);
    expect(layers.map((layer) => [layer.at, layer.gain])).toEqual([[0, 1], [0, 1], [0.1, 0.5], [0.1, 0.5], [0.2, 0.25], [0.2, 0.25]]);
  });
});
