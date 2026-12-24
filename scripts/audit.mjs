// 実際の Chrome で全効果音を検査する。1 つでも基準を外れたら終了コード 1。
//   - 音量: 目標との差、ピーク
//   - クリックノイズ: 始端・終端が 0 か、立ち上がりに段差がないか
//   - 帯域: 小型スピーカーでも聞こえるか、結果・通知の音が高域に偏りすぎないか
//   - 連打: エンジン全体の出力が割れないか、ノードが残らないか
//   - 書き出しコード: エンジンと同じ波形になるか
import { stripTypeScriptTypes } from 'node:module';
import { withBrowser } from './browser.mjs';

const verbose = process.argv.includes('--verbose');

/** 1 テーマぶんの音を 1 つずつ検査する */
async function auditTheme(page, theme) {
  const sounds = await page.evaluate(async (theme) => {
    const { RECIPES, SOUNDS, SoundEngine, renderRecipe } = await import('/src/sound-engine/index.ts');
    const { generateCode } = await import('/src/studio/codegen.ts');
    const { band, loudness, peak, SAMPLE_RATE, TARGETS } = await import('/scripts/loudness.js');
    const engine = new SoundEngine();
    const rows = [];
    for (const sound of Object.keys(RECIPES[theme])) {
      const resolved = engine.resolve(sound, theme);
      const samples = (await renderRecipe(resolved, SAMPLE_RATE)).getChannelData(0);
      const max = peak(samples);
      let extremePeak = 0;
      for (const tweak of [{ volume: 2 }, { volume: 2, cutoff: 4 }, { volume: 2, cutoff: 0.1 }, { volume: 2, pitch: 0.25 }, { volume: 2, pitch: 4, decay: 4 }]) {
        engine.setTweak(sound, { pitch: 1, decay: 1, cutoff: 1, ...tweak }, theme);
        const p = peak((await renderRecipe(engine.resolve(sound, theme), SAMPLE_RATE)).getChannelData(0));
        extremePeak = Math.max(extremePeak, Number.isFinite(p) ? p : Infinity);
      }
      engine.resetTweak(sound, theme);
      rows.push({
        theme,
        sound,
        ms: Math.round(resolved.duration * 1000),
        role: SOUNDS[sound].role,
        // 300 Hz 以下が出ないノート PC やスマートフォンでの音量低下
        smallSpeaker: loudness(await band(samples, 'highpass', 300)) - loudness(samples),
        // 4 kHz 以上が占める割合。0 dB に近いほど刺さる音になる
        harshness: loudness(await band(samples, 'highpass', 4000)) - loudness(samples),
        error: loudness(samples) - TARGETS[SOUNDS[sound].role],
        peak: max,
        extremePeak,
        first: Math.abs(samples[0]) / max,
        // 最初の 0.1 ms でピークの何割まで跳ねるか
        onset: peak(samples.slice(0, 5)) / max,
        last: peak(samples.slice(-48)) / max,
        code: generateCode(resolved, { name: 'exported', description: sound }),
      });
    }
    return rows;
  }, theme);

  const scripts = sounds.map(({ code }) => stripTypeScriptTypes(code));
  const codeErrors = await page.evaluate(async (list) => {
    const { SoundEngine, scheduleRecipe } = await import('/src/sound-engine/index.ts');
    const engine = new SoundEngine();
    const render = async (duration, schedule) => {
      const ctx = new OfflineAudioContext(1, Math.ceil((duration + 0.1) * 48000), 48000);
      Object.defineProperty(ctx, 'state', { value: 'running' });
      // 開始時刻がサンプル境界と重なると、丸め誤差だけで 1 サンプルずれるため避ける
      Object.defineProperty(ctx, 'currentTime', { value: 0.00021 });
      schedule(ctx);
      return (await ctx.startRendering()).getChannelData(0);
    };
    const errors = [];
    for (const { theme, sound, script } of list) {
      const { exported } = await import(`data:text/javascript,${encodeURIComponent(script)}`);
      const resolved = engine.resolve(sound, theme);
      const a = await render(resolved.duration, (ctx) => scheduleRecipe(ctx, ctx.destination, resolved, 0.00321));
      const b = await render(resolved.duration, (ctx) => exported(ctx));
      const scale = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      errors.push(a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0) / scale);
    }
    return errors;
  }, sounds.map(({ sound }, i) => ({ theme, sound, script: scripts[i] })));
  return sounds.map((row, i) => ({ ...row, codeError: codeErrors[i] }));
}

/** 25 ms 間隔で 2 秒間連打し、エンジンのリミッター通過後の波形を調べる */
const auditBursts = (page) =>
  page.evaluate(async () => {
    const { SoundEngine, THEMES } = await import('/src/sound-engine/index.ts');
    const { peak } = await import('/scripts/loudness.js');
    const RealContext = window.AudioContext;
    const results = [];
    for (const theme of THEMES) {
      for (const mix of [['complete'], ['error'], ['typing'], ['buttonPrimary'], ['complete', 'reminder', 'error', 'loaded', 'trash', 'mention'], ['startup', 'levelUp', 'stamp', 'payment']]) {
        let ctx;
        window.AudioContext = class extends OfflineAudioContext {
          constructor() {
            super(1, 48000 * 3, 48000);
            ctx = this;
          }
          get state() {
            return 'running';
          }
        };
        const engine = new SoundEngine({ theme, volume: 1 });
        await engine.unlock();
        for (let i = 1; i < 80; i++) {
          ctx.suspend(i * 0.025).then(() => {
            if (i === 1) for (const sound of mix) engine.play(sound);
            engine.play(mix[i % mix.length]);
            OfflineAudioContext.prototype.resume.call(ctx);
          });
        }
        const samples = (await ctx.startRendering()).getChannelData(0);
        results.push({ theme, mix: mix.join('+'), peak: peak(samples) });
      }
    }
    window.AudioContext = RealContext;
    return results;
  });

/** 実時間の AudioContext で連打し、鳴り終わったあとにノードが残らないことを確かめる */
const auditLeaks = (page) =>
  page.evaluate(async () => {
    const { SoundEngine, SOUND_IDS, THEMES } = await import('/src/sound-engine/index.ts');
    const alive = new Set();
    const { connect, disconnect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (...args) {
      alive.add(this);
      return connect.apply(this, args);
    };
    AudioNode.prototype.disconnect = function (...args) {
      alive.delete(this);
      return disconnect.apply(this, args);
    };
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const engine = new SoundEngine();
    await engine.unlock();
    const fixed = alive.size;
    let maxVoices = 0;
    for (let i = 0; i < 160; i++) {
      engine.setTheme(THEMES[i % THEMES.length]);
      engine.play(SOUND_IDS[(i * 7) % SOUND_IDS.length]);
      maxVoices = Math.max(maxVoices, engine.activeVoices);
      await wait(15);
    }
    await wait(2500);
    Object.assign(AudioNode.prototype, { connect, disconnect });
    return { maxVoices, voices: engine.activeVoices, nodes: alive.size - fixed };
  });
const { THEMES: themeNames } = await import('../src/sound-engine/catalog.ts');
const report = await withBrowser(async (openPage) => {
  const [bursts, leaks, ...themes] = await Promise.all([
    openPage().then(auditBursts),
    openPage().then(auditLeaks),
    ...themeNames.map(async (theme) => auditTheme(await openPage(), theme)),
  ]);
  return { sounds: themes.flat(), bursts, leaks };
});

const failures = [];
const check = (ok, message) => ok || failures.push(message);
const f = (value, digits = 3) => value.toFixed(digits);

for (const row of report.sounds) {
  const name = `${row.theme}/${row.sound}`;
  check(Math.abs(row.error) <= 1, `${name}: 音量が目標から ${f(row.error, 1)} dB ずれている`);
  check(row.peak <= 0.505, `${name}: ピーク ${f(row.peak)}`);
  check(row.first < 0.001 && row.onset < 0.2, `${name}: 立ち上がりに段差 ${f(row.onset)}`);
  check(row.last < 0.001, `${name}: 終端が 0 になっていない ${f(row.last, 5)}`);
  check(row.smallSpeaker > -6, `${name}: 小型スピーカーで ${f(-row.smallSpeaker, 1)} dB 小さくなる`);
  check(!['notice', 'triumph'].includes(row.role) || row.harshness < -2, `${name}: 高域に偏りすぎ ${f(row.harshness, 1)} dB`);
  check(Number.isFinite(row.extremePeak), `${name}: 微調整の端で発散する`);
  check(row.codeError < 0.01, `${name}: 書き出しコードの波形差 ${f(row.codeError, 4)}`);
  if (verbose) console.log(name.padEnd(28), `${row.ms}ms`.padStart(7), `peak ${f(row.peak)}`, `max-tweak ${f(row.extremePeak)}`, `onset ${f(row.onset)}`, `code ${f(row.codeError, 5)}`);
}
for (const { theme, mix, peak } of report.bursts) {
  check(peak < 1, `${theme} の連打（${mix}）が割れる: ${f(peak)}`);
  if (verbose) console.log('burst', theme, mix, f(peak));
}
const { leaks } = report;
check(leaks.maxVoices <= 16, `同時発音数が上限を超えた: ${leaks.maxVoices}`);
check(leaks.voices === 0 && leaks.nodes === 0, `ノードが残っている: ${JSON.stringify(leaks)}`);

const worst = (list) => Math.max(...list);
console.log(`検査した音: ${report.sounds.length}`);
console.log(`音量の目標とのずれ（最大）: ${f(worst(report.sounds.map((s) => Math.abs(s.error))), 2)} dB`);
console.log(`単音のピーク（最大）: ${f(worst(report.sounds.map((s) => s.peak)))} / 微調整の端: ${f(worst(report.sounds.map((s) => s.extremePeak)))}`);
console.log(`連打時のピーク（最大）: ${f(worst(report.bursts.map((b) => b.peak)))}`);
console.log(`書き出しコードの波形差（最大）: ${f(worst(report.sounds.map((s) => s.codeError)), 5)}`);
console.log(`連打後に残ったノード: ${leaks.nodes}（最大同時発音 ${leaks.maxVoices}）`);
if (failures.length > 0) {
  console.error(`\n${failures.length} 件の問題:\n${failures.map((m) => `  - ${m}`).join('\n')}`);
  process.exitCode = 1;
}
