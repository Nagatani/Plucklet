/** プレイグラウンドの余白と角丸が、決めた刻みから外れていないことを確かめる。 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('../src/studio/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// 1px は罫線の太さ。線と重ねたり、線を隙間として見せたりするときに使う
const SPACES = [0, 1, 4, 8, 12, 16, 24, 32, 48, 64];

it('余白は、決めた刻みだけを使う', () => {
  const declarations = [...css.matchAll(/^\s*((?:margin|padding|gap|row-gap|column-gap)[a-z-]*:\s*[^;]+);/gm)].map((match) => match[1]!);
  expect(declarations.length).toBeGreaterThan(50);
  const off = declarations.filter(
    (text) => !text.includes('calc(') && [...text.matchAll(/(\d*\.?\d+)(px|r?em)\b/g)].some(([, value, unit]) => unit !== 'px' || !SPACES.includes(Number(value))),
  );
  expect(off).toEqual([]);
});

it('角丸は、変数の 4 種類だけを使う', () => {
  const values = [...css.matchAll(/border(?:-[a-z]+)*-radius:\s*([^;]+);/g)].map((match) => match[1]!);
  expect(values.filter((value) => !/^var\(--radius-(?:sm|md|lg|full)\)$/.test(value))).toEqual([]);
  expect([...css.matchAll(/--radius-(\w+):/g)].map((match) => match[1])).toEqual(['sm', 'md', 'lg', 'full']);
});
