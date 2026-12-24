// Vite の開発サーバーと Chrome を立ち上げ、ページ内でコアモジュールを直接動かすための共通処理。
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/**
 * `run` には、互いに独立したページを開く関数を渡す。並列に使ってよい。
 * @template T @param {(openPage: (path?: string, options?: import('playwright-core').BrowserContextOptions) => Promise<import('playwright-core').Page>) => Promise<T>} run
 */
export async function withBrowser(run) {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('開発サーバーの URL を取得できませんでした');
  const browser = await chromium.launch({
    channel: process.env.PLUCKLET_BROWSER ?? 'chrome',
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  const openPage = async (path = 'scripts/blank.html', options = {}) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'warning' && console.warn(m.text()));
    page.on('pageerror', (e) => {
      console.error(e);
      process.exitCode = 1;
    });
    await page.goto(new URL(path, url).href);
    return page;
  };
  try {
    return await run(openPage);
  } finally {
    await browser.close();
    await server.close();
  }
}
