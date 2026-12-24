import { describe, expect, it } from 'vitest';
import { encodeWav } from '../src/sound-engine';

const ascii = (view: DataView, offset: number) =>
  String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(offset + i)));

describe('encodeWav', () => {
  it('モノラルのヘッダを正しく書く', () => {
    const view = new DataView(encodeWav([new Float32Array(100)], 44100));
    expect(view.byteLength).toBe(244);
    expect(ascii(view, 0)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(236);
    expect(ascii(view, 8)).toBe('WAVE');
    expect(ascii(view, 12)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(88200);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(view, 36)).toBe('data');
    expect(view.getUint32(40, true)).toBe(200);
  });

  it('ステレオは左右を交互に並べる', () => {
    const view = new DataView(encodeWav([Float32Array.of(1, 0), Float32Array.of(-1, 0.5)], 48000));
    expect(view.getUint32(28, true)).toBe(192000);
    expect(view.getUint16(32, true)).toBe(4);
    expect([44, 46, 48, 50].map((o) => view.getInt16(o, true))).toEqual([32767, -32767, 0, 16384]);
  });

  it('0 dBFS を超える波形は比率を保って下げる', () => {
    const view = new DataView(encodeWav([Float32Array.of(2, 1, -2)], 44100));
    expect([44, 46, 48].map((o) => view.getInt16(o, true))).toEqual([32767, 16384, -32767]);
  });

  it('不正な引数は例外にする', () => {
    expect(() => encodeWav([], 44100)).toThrow(RangeError);
    expect(() => encodeWav([new Float32Array(1), new Float32Array(2)], 44100)).toThrow(RangeError);
    expect(() => encodeWav([new Float32Array(1)], 0)).toThrow(RangeError);
  });
});
