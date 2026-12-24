import { describe, expect, it } from 'vitest';
import { DEFAULT_TWEAK, parsePreset, sanitizeTweak, SoundEngine, TWEAK_RANGES } from '../src/sound-engine';

describe('sanitizeTweak', () => {
  it('範囲外の値を丸める', () => {
    expect(sanitizeTweak({ pitch: 100, decay: -1, cutoff: 0, volume: 9 })).toEqual({
      pitch: TWEAK_RANGES.pitch.max,
      decay: TWEAK_RANGES.decay.min,
      cutoff: TWEAK_RANGES.cutoff.min,
      volume: TWEAK_RANGES.volume.max,
    });
  });

  it.each([null, undefined, 'x', 3, [], { pitch: NaN }, { pitch: Infinity }, { pitch: '2' }])(
    '不正な入力 %j は既定値になる',
    (input) => expect(sanitizeTweak(input)).toEqual(DEFAULT_TWEAK),
  );

  it('一部だけ指定したとき、残りは base を引き継ぐ', () => {
    const base = { pitch: 2, decay: 2, cutoff: 2, volume: 1.5 };
    expect(sanitizeTweak({ decay: 0.5 }, base)).toEqual({ ...base, decay: 0.5 });
  });
});

describe('プリセット', () => {
  it('書き出した JSON を別のエンジンへ読み込める', () => {
    const source = new SoundEngine({ theme: 'retro' });
    source.setTweak('success', { pitch: 1.5 });
    source.setTweak('hover', { volume: 0.4 }, 'organic');

    const target = new SoundEngine();
    target.importPreset(JSON.stringify(source.exportPreset()));

    expect(target.theme).toBe('retro');
    expect(target.getTweak('success').pitch).toBe(1.5);
    expect(target.getTweak('hover', 'organic').volume).toBe(0.4);
    expect(target.exportPreset()).toEqual(source.exportPreset());
  });

  it('既定値に戻した調整は書き出さない', () => {
    const engine = new SoundEngine();
    engine.setTweak('copy', { pitch: 2 });
    engine.resetTweak('copy');
    expect(engine.exportPreset().tweaks).toEqual({});
  });

  it('未知の項目を捨て、値を丸める', () => {
    const json = `{"format":"plucklet-preset","version":1,"theme":"modern","tweaks":{
      "modern":{"success":{"pitch":99},"nope":{"pitch":2},"__proto__":{"pitch":2},"toString":{"pitch":2}},
      "vaporwave":{"success":{"pitch":2}},"retro":[1]}}`;
    expect(parsePreset(json).tweaks).toEqual({ modern: { success: { ...DEFAULT_TWEAK, pitch: 4 } } });
  });

  it.each([
    ['壊れた JSON', '{'],
    ['別形式', '{"theme":"modern"}'],
    ['未対応バージョン', '{"format":"plucklet-preset","version":2,"theme":"modern"}'],
    ['未知のテーマ', '{"format":"plucklet-preset","version":1,"theme":"x"}'],
    ['null', 'null'],
  ])('%s は例外にし、現在の設定を変えない', (_, input) => {
    const engine = new SoundEngine({ theme: 'organic' });
    engine.setTweak('drop', { decay: 2 });
    const before = engine.exportPreset();
    expect(() => engine.importPreset(input)).toThrow();
    expect(engine.exportPreset()).toEqual(before);
  });
});
