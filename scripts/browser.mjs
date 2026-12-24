// Vite の開発サーバーと Chrome を立ち上げ、ページ内でコアモジュールを直接動かすための共通処理。
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/** @template T @param {(page: import('playwright-core').Page, url: string) => Promise<T>} run */
export async function withBrowser(run) {
  const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('開発サーバーの URL を取得できませんでした');
  const browser = await chromium.launch({
    channel: process.env.PLUCKLET_BROWSER ?? 'chrome',
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  try {
    const page = await browser.newPage();
    page.on('console', (m) => m.type() === 'warning' && console.warn(m.text()));
    page.on('pageerror', (e) => console.error(e));
    await page.goto(new URL('scripts/blank.html', url).href);
    return await run(page, url);
  } finally {
    await browser.close();
    await server.close();
  }
}
