// 全効果音を実ブラウザでレンダリングし、役割ごとの目標音量に揃える補正値を levels.ts に書き出す。
import { writeFile } from 'node:fs/promises';
import { withBrowser } from './browser.mjs';

const { THEMES } = await import('../src/sound-engine/catalog.ts');

/** 1 テーマぶんの補正値を測る */
async function calibrateTheme(page, theme) {
  const levels = await page.evaluate(async (theme) => {
    const { RECIPES, SOUNDS, renderRecipe, resolveRecipe } = await import('/src/sound-engine/index.ts');
    const { loudness, peak, SAMPLE_RATE, TARGETS } = await import('/scripts/loudness.js');
    const MAX_PEAK = 0.5;
    const result = {};
    for (const [sound, recipe] of Object.entries(RECIPES[theme])) {
      const buffer = await renderRecipe(resolveRecipe(recipe), SAMPLE_RATE);
      const samples = buffer.getChannelData(0);
      const wanted = 10 ** ((TARGETS[SOUNDS[sound].role] - loudness(samples)) / 20);
      const limit = MAX_PEAK / peak(samples);
      if (wanted > limit) console.warn(theme, sound, 'peak limited', 20 * Math.log10(limit / wanted));
      result[sound] = Number(Math.min(wanted, limit).toPrecision(4));
    }
    return result;
  }, theme);
  return [theme, levels];
}

const levels = await withBrowser((openPage) => Promise.all(THEMES.map(async (theme) => calibrateTheme(await openPage(), theme))));

const body = levels
  .map(([theme, sounds]) => {
    const rows = Object.entries(sounds).map(([sound, level]) => `    ${sound}: ${level},`);
    return `  ${theme}: {\n${rows.join('\n')}\n  },`;
  })
  .join('\n');

await writeFile(
  new URL('../src/sound-engine/levels.ts', import.meta.url),
  `// \`npm run calibrate\` による自動生成。手で編集せず、レシピを変えたら実行し直すこと。
import type { SoundId, ThemeName } from './catalog';

/** テーマ間・効果音間の音量を揃える補正値 */
export const LEVELS: Readonly<Record<ThemeName, Readonly<Record<SoundId, number>>>> = {
${body}
};
`,
);
console.log('src/sound-engine/levels.ts を更新しました');
