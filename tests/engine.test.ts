import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOUND_IDS, SoundEngine, THEMES, type ThemeName } from '../src/sound-engine';
import { FakeAudioContext } from './fake-audio';

beforeEach(() => {
  FakeAudioContext.instances = [];
  FakeAudioContext.initialState = 'running';
  FakeAudioContext.initialTime = 1;
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const context = () => FakeAudioContext.instances[0]!;
const masterGain = () => context().nodes[0]!.gain;

describe('初期化', () => {
  it('最初の再生まで AudioContext を作らず、その後は使い回す', () => {
    const engine = new SoundEngine();
    engine.setTheme('retro');
    engine.setVolume(0.5);
    expect(FakeAudioContext.instances).toHaveLength(0);
    engine.play('success');
    engine.play('error');
    expect(FakeAudioContext.instances).toHaveLength(1);
  });

  it('Web Audio がない環境でも例外を投げない', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(new SoundEngine().play('success')).toBe(false);
  });

  it('停止中の AudioContext は resume を待ってから鳴らす', async () => {
    FakeAudioContext.initialState = 'suspended';
    const engine = new SoundEngine();
    expect(engine.play('success')).toBe(true);
    expect(context().sources).toHaveLength(0);
    await context().allow();
    expect(context().sources.length).toBeGreaterThan(0);
  });

  it('時計が動き出すまで待ち、音の頭が欠けないようにする', async () => {
    vi.useFakeTimers();
    FakeAudioContext.initialTime = 0;
    const engine = new SoundEngine();
    engine.play('success');
    await vi.advanceTimersByTimeAsync(50);
    expect(context().sources).toHaveLength(0);
    context().currentTime = 0.04;
    await vi.advanceTimersByTimeAsync(10);
    for (const source of context().sources) expect(source.startTime).toBeGreaterThan(0.04);
    expect(context().sources.length).toBeGreaterThan(0);
  });

  it.each([
    { hasBeenActive: false, wait: 600, plays: false },
    { hasBeenActive: true, wait: 600, plays: true },
    { hasBeenActive: true, wait: 1500, plays: false },
  ])('操作済み=$hasBeenActive で $wait ms 待った再生要求 → 鳴る=$plays', async ({ hasBeenActive, wait, plays }) => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive } });
    FakeAudioContext.initialState = 'suspended';
    const engine = new SoundEngine();
    engine.play('hover');
    vi.advanceTimersByTime(wait);
    await context().allow();
    expect(context().sources.length > 0).toBe(plays);
  });

  it('音声をまとめて計算する端末では、その分だけ先に予約する', () => {
    const engine = new SoundEngine();
    engine.play('hover');
    Object.assign(context(), { baseLatency: 0.02 });
    engine.play('success');
    expect(Math.min(...context().sources.map((source) => source.startTime!))).toBeCloseTo(1.003);
    expect(context().sources.at(-1)!.startTime).toBeGreaterThanOrEqual(1.023);
  });

  it('起動直後は時計が一気に進むので、余裕を多めに取る', () => {
    FakeAudioContext.initialTime = 0.02;
    new SoundEngine().play('success');
    expect(context().sources[0]!.startTime).toBeCloseTo(0.068);
  });

  it('dispose 後の再生で作り直す', async () => {
    const engine = new SoundEngine();
    engine.play('success');
    await engine.dispose();
    expect(context().state).toBe('closed');
    expect(engine.play('success')).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(2);
  });
});

describe('テーマ', () => {
  it('既定は modern で、切り替えると合成内容が変わる', () => {
    const engine = new SoundEngine();
    expect(engine.theme).toBe('modern');
    const variants = THEMES.map((theme) => {
      engine.setTheme(theme);
      expect(engine.theme).toBe(theme);
      return JSON.stringify(engine.resolve('success'));
    });
    expect(new Set(variants).size).toBe(THEMES.length);
  });

  it('未知のテーマは例外にし、現在のテーマを保つ', () => {
    const engine = new SoundEngine({ theme: 'organic' });
    expect(() => engine.setTheme('vaporwave' as ThemeName)).toThrow(RangeError);
    expect(engine.theme).toBe('organic');
  });

  it('変更を通知し、同じテーマでは通知しない', () => {
    const engine = new SoundEngine();
    const listener = vi.fn();
    const off = engine.on('change', listener);
    engine.setTheme('retro');
    engine.setTheme('retro');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    engine.setTheme('modern');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('音量とミュート', () => {
  it('音量を 0〜1 に丸め、非有限値は無視する', () => {
    const engine = new SoundEngine({ volume: 5 });
    expect(engine.volume).toBe(1);
    engine.setVolume(-1);
    expect(engine.volume).toBe(0);
    engine.setVolume(0.3);
    engine.setVolume(NaN);
    expect(engine.volume).toBe(0.3);
  });

  it('ミュート中は発音せず、解除すると元の音量に戻る', () => {
    const engine = new SoundEngine({ volume: 0.6 });
    engine.play('success');
    const before = context().sources.length;
    engine.toggleMute();
    expect(masterGain().events.at(-1)).toMatchObject({ type: 'target', value: 0 });
    expect(engine.play('error')).toBe(false);
    expect(context().sources).toHaveLength(before);
    engine.toggleMute();
    expect(masterGain().events.at(-1)).toMatchObject({ type: 'target', value: 0.6 });
  });
});

describe('発音数とリソース', () => {
  it('上限を超えたら古いボイスから止める', () => {
    const engine = new SoundEngine({ maxVoices: 3 });
    engine.play('complete');
    const first = context().sources.slice();
    for (let i = 0; i < 5; i++) {
      context().advance(0.03);
      engine.play('complete');
      expect(engine.activeVoices).toBeLessThanOrEqual(3);
    }
    for (const source of first) expect(source.stopTime).toBeLessThan(1.2);
  });

  it('同じ音のごく短い再トリガーを無視し、別の音は通す', () => {
    const engine = new SoundEngine();
    expect(engine.play('typing')).toBe(true);
    expect(engine.play('typing')).toBe(false);
    expect(engine.play('hover')).toBe(true);
    context().advance(0.03);
    expect(engine.play('typing')).toBe(true);
  });

  it('鳴り終わると、全テーマ・全効果音でノードをすべて切り離す', () => {
    const engine = new SoundEngine({ maxVoices: 64 });
    engine.play('hover');
    context().advance(10);
    const fixed = context().nodes.filter((node) => !node.disconnected).length;
    for (const theme of THEMES) {
      engine.setTheme(theme);
      for (const sound of SOUND_IDS) engine.play(sound);
      context().advance(10);
      expect(engine.activeVoices).toBe(0);
      expect(context().nodes.filter((node) => !node.disconnected)).toHaveLength(fixed);
    }
  });

  it('stopAll はフェードしてから止め、ノードを解放する', () => {
    const engine = new SoundEngine();
    engine.play('complete');
    context().advance(0.05);
    engine.stopAll();
    expect(engine.activeVoices).toBe(0);
    for (const source of context().sources) expect(source.stopTime).toBeCloseTo(1.06);
    context().advance(0.02);
    expect(context().sources.every((source) => source.disconnected)).toBe(true);
  });
});
