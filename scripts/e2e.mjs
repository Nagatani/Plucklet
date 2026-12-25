// プレイグラウンドを実際の Chrome で操作し、主要な機能を確かめる。
// --screenshots <dir> を付けると各画面の画像も保存する。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { withBrowser } from './browser.mjs';

const flag = process.argv.indexOf('--screenshots');
const shots = flag > 0 ? process.argv[flag + 1] : undefined;
const shot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });

const engine = (page, body) => page.evaluate(`import('/src/sound-engine/index.ts').then(({ sounds }) => (${body}))`);
const recordPlays = (page) =>
  engine(page, `(window.plays = [], sounds.on('play', (e) => window.plays.push(e.sound)), true)`);
const takePlays = (page) => page.evaluate('window.plays.splice(0)');

const scenarios = {
  async 試聴とテーマ切り替え(open) {
    const page = await open('', { viewport: { width: 1440, height: 1000 } });
    assert.equal(await engine(page, 'sounds.context'), null, '操作前に AudioContext を作らない');
    await recordPlays(page);
    assert.equal(await page.locator('.card').count(), 70);
    await page.locator('.card', { hasText: 'プライマリボタン' }).click();
    await page.keyboard.press('q');
    await page.waitForTimeout(80);
    await page.keyboard.press('Shift+Digit0');
    assert.equal(await engine(page, 'sounds.theme'), 'dream');
    await page.keyboard.press('Shift+Digit3');
    assert.equal(await engine(page, 'sounds.theme'), 'retro');
    await page.waitForTimeout(60);
    await shot(page, 'board-retro');
    assert.equal((await takePlays(page))[0], 'buttonPrimary');
    await page.keyboard.press('m');
    assert.equal(await engine(page, 'sounds.muted'), true);
    await page.keyboard.press('m');

    // 波形表示が実際に描かれ、無音になると描画が止まる
    await page.getByRole('button', { name: 'スペクトラム' }).click();
    await page.locator('.card', { hasText: 'リマインダー' }).click();
    await page.waitForTimeout(250);
    const pixels = () => page.locator('canvas').evaluate((c) => c.toDataURL());
    const during = await pixels();
    await page.waitForTimeout(60);
    assert.notEqual(await pixels(), during, '再生中は描画が動く');
    await page.getByRole('button', { name: 'Modern' }).click();
    await page.waitForTimeout(400);
    await shot(page, 'board-modern');
    await page.waitForTimeout(2200);
    const idle = await pixels();
    await page.waitForTimeout(100);
    assert.equal(await pixels(), idle, '無音なら描画が止まる');
  },

  async 最初の1音(open) {
    // 起動直後の音の頭が欠けず、2 回目と同じ大きさで鳴ること
    const page = await open('');
    await page.evaluate(async () => {
      const { sounds } = await import('/src/sound-engine/index.ts');
      // 頭が 1.5 ms でも欠けると長さに表れる。ピークは欠けなくても 2 割ほど揺れるので、大きさの目安にだけ使う
      window.measure = (samples, rate, gain = 1) => {
        const level = samples.map((v) => Math.abs(v * gain));
        const heard = (v) => v > 1e-4;
        return { ms: ((level.findLastIndex(heard) - level.findIndex(heard)) / rate) * 1000, peak: Math.max(...level) };
      };
      window.heard = [];
      sounds.on('play', () => {
        const analyser = sounds.createAnalyser({ fftSize: 16384 });
        setTimeout(() => {
          const samples = new Float32Array(16384);
          analyser.getFloatTimeDomainData(samples);
          window.heard.push(window.measure(samples, sounds.context.sampleRate));
        }, 250);
      });
    });
    for (let i = 0; i < 2; i++) {
      await page.locator('.card').first().click();
      await page.waitForTimeout(450);
    }
    const [first, second] = await page.evaluate('window.heard');
    const assertWhole = (name, { ms, peak }) => assert.ok(ms > 63 && peak > 0.17 && peak < 0.28, `${name}が欠けている: ${ms} ms / ピーク ${peak}`);
    assertWhole('1 音目', first);
    assertWhole('2 音目', second);
    // 書き出した関数も、作ったばかりの AudioContext で頭が欠けない
    const code = await page.evaluate(`import('/src/studio/export.ts').then((m) => m.codeFor('buttonPrimary'))`);
    const exported = await page.evaluate(async (script) => {
      const { exported: play } = await import(`data:text/javascript,${encodeURIComponent(script)}`);
      const ctx = new AudioContext();
      const analyser = new AnalyserNode(ctx, { fftSize: 16384 });
      Object.defineProperty(ctx, 'destination', { value: analyser });
      play(ctx);
      await new Promise((resolve) => setTimeout(resolve, 250));
      const samples = new Float32Array(16384);
      analyser.getFloatTimeDomainData(samples);
      return window.measure(samples, ctx.sampleRate, 0.8); // マスター音量ぶんを揃える
    }, stripTypeScriptTypes(code).replace(/function \w+/, 'function exported'));
    assertWhole('書き出した関数', exported);

    // 鳴り終わったあとも波形の形が残る
    const top = await page.locator('canvas').evaluate((c) => {
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const index = data.findIndex((v, i) => i % 4 === 2 && v > 200 && data[i - 2] < 180 && data[i + 1] > 60);
      return Math.floor(index / 4 / c.width) / c.height;
    });
    assert.ok(top < 0.4, `残った波形が平ら: ${top}`);
  },

  async 調整とリセット(open) {
    const page = await open('');
    await page.locator('.card', { hasText: 'メンション' }).click();
    const pitch = page.getByLabel('ベース周波数');
    await pitch.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    assert.ok(Math.abs((await engine(page, `sounds.getTweak('mention').pitch`)) - 2) < 1e-6, '12 回で 1 オクターブ上がる');
    const volume = page.locator('#param-volume');
    await volume.fill('0');
    assert.equal(await engine(page, `sounds.getTweak('mention').volume`), 0);
    await volume.press('ArrowRight');
    assert.ok(Math.abs((await engine(page, `sounds.getTweak('mention').volume`)) - 0.05) < 1e-6);

    await page.waitForTimeout(400);
    await page.reload();
    assert.ok((await engine(page, `sounds.getTweak('mention').pitch`)) > 1.9, '再読み込み後も残る');
    await page.locator('.card', { hasText: 'メンション' }).click();
    await page.getByRole('button', { name: '初期値に戻す' }).click();
    assert.deepEqual(await engine(page, `sounds.getTweak('mention')`), { pitch: 1, decay: 1, cutoff: 1, volume: 1 });
  },

  async 書き出しと読み込み(open) {
    const page = await open('', { permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
    await page.locator('.card').filter({ has: page.locator('code', { hasText: /^success$/ }) }).click();
    await page.getByRole('button', { name: 'TypeScript をコピー' }).click();
    await page.getByText('TypeScript をコピーしました').waitFor();
    assert.match(await page.evaluate('navigator.clipboard.readText()'), /export function playSuccessModern\(/);

    const save = async (name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
      return { name: download.suggestedFilename(), data: await readFile(await download.path()) };
    };
    const wav = await save('WAV を保存');
    assert.equal(wav.name, 'plucklet-modern-success.wav');
    assert.equal(wav.data.toString('latin1', 0, 4), 'RIFF');
    assert.equal(wav.data.readUInt32LE(40), wav.data.length - 44);
    assert.ok(wav.data.subarray(44).some((byte) => byte !== 0), '無音ではない');

    await engine(page, `sounds.setTweak('success', { pitch: 1.5 })`);
    const preset = await save('JSON を書き出す');
    await page.getByRole('button', { name: '全テーマの調整を消す' }).click();
    assert.equal(await engine(page, `sounds.getTweak('success').pitch`), 1);
    const load = (buffer) => page.locator('input[type=file]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer });
    await load(preset.data);
    await page.getByText('プリセットを読み込みました').waitFor();
    assert.equal(await engine(page, `sounds.getTweak('success').pitch`), 1.5);
    await load(Buffer.from('{}'));
    await page.getByText('Plucklet のプリセットではありません').waitFor();
    assert.equal(await engine(page, `sounds.getTweak('success').pitch`), 1.5);
  },

  async 実用テスト(open) {
    const page = await open('', { viewport: { width: 1440, height: 1000 } });
    await page.getByRole('tab', { name: '実用テスト' }).click();
    await recordPlays(page);
    const expectPlay = async (sound) => {
      await page.waitForTimeout(40);
      const plays = await takePlays(page);
      assert.equal(plays.filter((s) => s === sound).length, 1, `${sound} が 1 回だけ鳴る: ${plays}`);
    };
    await page.getByRole('switch', { name: 'この画面でホバー音を鳴らす' }).click();
    await takePlays(page);
    await page.getByRole('switch', { name: 'オフラインで使う' }).click();
    await expectPlay('toggleOn');
    await page.getByRole('checkbox', { name: '利用規約に同意する' }).click();
    await expectPlay('checkboxOn');

    await page.getByLabel('メールアドレス').fill('x');
    await expectPlay('typing');
    // 入力欄ではショートカットが働かない
    await page.getByLabel('メールアドレス').press('3');
    await expectPlay('typing');
    await page.getByRole('button', { name: '保存する' }).click();
    await expectPlay('error');
    await shot(page, 'demo-form');
    await page.getByLabel('メールアドレス').fill('a@example.com');
    await page.waitForTimeout(40);
    await takePlays(page);
    await page.getByRole('button', { name: '保存する' }).click();
    await expectPlay('success');

    await page.getByRole('tab', { name: '通知' }).click();
    await expectPlay('tabSwitch');
    await page.getByRole('button', { name: '容量の警告' }).click();
    await expectPlay('warning');
    await shot(page, 'demo-notifications');

    await page.getByRole('tab', { name: '画面の動き' }).click();
    await expectPlay('tabSwitch');
    await page.getByRole('button', { name: 'ポップアップを開く' }).click();
    await expectPlay('popupOpen');
    await shot(page, 'demo-modal');
    await page.keyboard.press('Escape');
    await expectPlay('popupClose');
    await page.getByRole('button', { name: 'ドロワーを開く' }).click();
    await expectPlay('drawerOpen');
    await page.mouse.click(100, 500);
    await expectPlay('drawerClose');

    const items = page.locator('.sortable li');
    const center = async (locator) => {
      const box = await locator.boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    await page.mouse.move(...(await center(items.nth(0))));
    await page.mouse.down();
    await page.mouse.move(...(await center(items.nth(2))), { steps: 12 });
    await shot(page, 'demo-drag');
    await page.mouse.up();
    assert.deepEqual(await items.allTextContents(), ['ロゴ案.png', '議事録.txt', '企画書.pdf', '見積書.xlsx']);
    await page.waitForTimeout(40);
    const drag = await takePlays(page);
    assert.equal(drag[0], 'pickup');
    assert.equal(drag.at(-1), 'drop');
    await page.mouse.move(...(await center(items.nth(1))));
    await page.mouse.down();
    await page.mouse.move(...(await center(page.locator('.trash'))), { steps: 8 });
    await page.mouse.up();
    assert.equal(await items.count(), 3);
    assert.equal((await takePlays(page)).at(-1), 'trash');
    await page.getByRole('button', { name: '元に戻す' }).last().click();
    assert.equal(await items.count(), 4);
    await items.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await items.nth(1).textContent(), 'ロゴ案.png');
  },

  async 狭い画面(open) {
    const page = await open('', { viewport: { width: 375, height: 800 } });
    for (const tab of ['サウンドボード', '実用テスト']) {
      await page.getByRole('tab', { name: tab }).click();
      for (const width of [1100, 900, 375]) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(300);
        const overflow = await page.evaluate('document.documentElement.scrollWidth - innerWidth');
        assert.ok(overflow <= 0, `${tab} が幅 ${width}px で横に ${overflow}px はみ出す`);
      }
      await shot(page, `mobile-${tab === '実用テスト' ? 'demo' : 'board'}`);
    }
  },
};

await withBrowser(async (openPage) => {
  const results = await Promise.allSettled(Object.values(scenarios).map((run) => run(openPage)));
  results.forEach((result, i) => {
    const name = Object.keys(scenarios)[i];
    if (result.status === 'fulfilled') return console.log(`✓ ${name}`);
    console.error(`✗ ${name}\n`, result.reason);
    process.exitCode = 1;
  });
});
