import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECIPES, resolveRecipe, scheduleRecipe, SOUND_IDS, THEMES } from '../src/sound-engine';
import { generateCode } from '../src/studio/codegen';
import { asContext, FakeAudioContext, type FakeNode } from './fake-audio';

const tweak = { pitch: 1.3, decay: 0.8, cutoff: 0.9, volume: 1.2 };
/** 書き出し時の丸めをあらかじめ適用し、比較から丸め誤差を除く */
const roundAll = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Number(v.toPrecision(6)) : v))) as T;

const all = THEMES.flatMap((theme) =>
  SOUND_IDS.map((sound) => {
    const resolved = roundAll(resolveRecipe(RECIPES[theme][sound], { tweak, level: 0.5 }));
    return { theme, sound, resolved, code: generateCode(resolved, { name: 'playIt', description: `${theme} ${sound}` }) };
  }),
);

/** 音に影響する内容だけを取り出す。並び順の違いは無視する */
function describeGraph(ctx: FakeAudioContext): string[] {
  const n = (value: number) => Number(value.toPrecision(7));
  const describeNode = (node: FakeNode): string => {
    const params = (['gain', 'frequency', 'Q'] as const).map((key) => {
      const events = node[key].events;
      // 値が変わらないランプは書き方が違っても音は同じ
      const changes = events.filter((e, i) => i === 0 || e.type !== 'exponential' || n(e.value) !== n(events[i - 1]!.value));
      return `${key}=${n(node[key].value)}:${changes.map((e) => `${e.type},${n(e.value)},${n(e.time)}`).join(';')}`;
    });
    const targets = node.outputs.map((o) => ('kind' in o ? describeNode(o) : 'param'));
    const noise = node.buffer ? n(node.buffer.data.reduce((sum, v, i) => sum + v * (i % 97), 0)) : '';
    const wave = node.wave ? n(node.wave.reduce((sum, v, i) => sum + v * i, 0)) : node.type;
    return [node.kind, wave, noise, node.startTime && n(node.startTime), node.stopTime && n(node.stopTime), ...params, '→', ...targets].join(' ');
  };
  return ctx.sources.map(describeNode).sort();
}

const run = (code: string) => {
  const js = stripTypeScriptTypes(code).replace('export function', 'return function');
  return new Function(js)() as (ctx: AudioContext) => void;
};

describe('generateCode', () => {
  it.each(all)('$theme / $sound はエンジンと同じノードグラフを作り、後始末する', ({ resolved, code }) => {
    const expected = new FakeAudioContext();
    scheduleRecipe(asContext(expected), asContext(expected).destination, resolved, 0.003);
    const actual = new FakeAudioContext();
    run(code)(asContext(actual));

    expect(describeGraph(actual)).toEqual(describeGraph(expected));
    actual.advance(20);
    expect(actual.nodes.every((node) => node.disconnected)).toBe(true);
  });

  it('使わない機能のコードを含めない', () => {
    const code = all.find((x) => x.theme === 'retro' && x.sound === 'badge')!.code;
    expect(code).not.toMatch(/fmRatio|createBufferSource|import /);
  });

  it('全コードが strict な型チェックを通る', () => {
    const dir = mkdtempSync(join(tmpdir(), 'plucklet-'));
    try {
      const files = all.map(({ theme, sound, code }) => {
        const file = join(dir, `${theme}-${sound}.ts`);
        writeFileSync(file, code);
        return file;
      });
      const tsc = join(import.meta.dirname, '../node_modules/typescript/bin/tsc');
      const flags = ['--noEmit', '--strict', '--noUnusedLocals', '--noUncheckedIndexedAccess', '--target', 'ES2022', '--module', 'ESNext', '--lib', 'ES2022,DOM', '--types', ''];
      try {
        execFileSync(process.execPath, [tsc, ...flags, ...files], { encoding: 'utf8', cwd: dir });
      } catch (error) {
        throw new Error((error as { stdout: string }).stdout.slice(0, 3000));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
