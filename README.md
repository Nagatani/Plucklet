# Plucklet

音声ファイルを使わず、Web Audio API だけで UI 効果音を鳴らす TypeScript モジュールです。
ブラウザ上で試聴・調整・書き出しができるプレイグラウンドも付いています。

**[プレイグラウンドを開く](https://nagatani.github.io/Plucklet/)**（インストール不要）

![プレイグラウンドの画面](docs/screenshot.png)

- **86 種類の効果音 × 10 テーマ**（Modern / Organic / Retro 8-bit / Cyberpunk / Felt / Mechanical / Wa / Crystal / Vintage / Dream）
- **実行時の依存ゼロ**。フォルダをコピーするだけで使えます
- **1 行でテーマ切り替え**。アプリ全体の効果音の雰囲気が変わります
- テーマ間・効果音間の音量は実測で揃えてあります

## プレイグラウンドを手元で動かす

Node.js 22.13 以上が必要です。

```sh
npm install
npm run dev
```

| 操作 | キー |
| --- | --- |
| 効果音を鳴らす | カードに表示されたキー（`1`〜`0`、`Q`〜`P` など）。表示のないカードはクリックで |
| テーマを切り替える | `Shift` + `1`〜`9`、`0` |
| 選択中の音をもう一度鳴らす | `Space` |
| ミュート | `M` |

選んだ音は、右の調整パネルからピッチ・長さ・カットオフ・音量を変えられます。調整した音の書き出し方は 3 通りです。

| 書き出し | 用途 |
| --- | --- |
| TypeScript をコピー | その音だけを鳴らす、依存なしの関数。1〜2 音だけ欲しいとき |
| WAV を保存 | 動画編集やネイティブアプリなど、Web 以外で使うとき |
| JSON を書き出す | 全テーマの調整内容。自分のアプリの `importPreset()` でも読み込めます |

## 自分のアプリで使う

入れ方の選び方、CLI で入れる場合の違い、注意事項は [使い方](docs/usage.md) にまとめています。

`src/sound-engine/` をフォルダごとプロジェクトへコピーし、import します。

```ts
import { play, setTheme } from './sound-engine';

setTheme('organic'); // 省略時は 'modern'

saveButton.addEventListener('click', () => play('success'));
```

`AudioContext` は最初の `play()` で作られるので、初期化の処理は要りません。

> ブラウザの制限により、ページを開いてから最初のクリックやキー入力があるまで音は鳴りません。
> それより前に呼ばれた `play()` は、あとでまとめて鳴ることのないよう捨てられます。

モノレポ（npm / pnpm の workspaces や git submodule）に置いた場合は、コピーせずにパッケージ名でも読み込めます。
TypeScript のまま公開しているので、Vite などのバンドラーが必要です。

```ts
import { play } from 'plucklet';
import { SOUNDS } from 'plucklet/catalog'; // 一覧だけ（音源は含まない）
```

### 音量とミュート

```ts
import { setMuted, setVolume, sounds } from './sound-engine';

setVolume(0.5); // 0〜1
setMuted(true);
sounds.toggleMute();
```

設定は保存されません。必要なら `localStorage` などに保存し、起動時に渡してください。

### 音を調整する

```ts
import { sounds } from './sound-engine';

// 値はすべて元の音に対する倍率。範囲外の値は丸められる
sounds.setTweak('success', { pitch: 1.2, decay: 0.8 });

// プレイグラウンドで書き出した JSON を使う
import preset from './plucklet-preset.json';
sounds.importPreset(preset);
```

### 設定を変えたエンジンを作る

```ts
import { SoundEngine } from './sound-engine';

const game = new SoundEngine({ theme: 'retro', volume: 0.6, maxVoices: 24 });
game.play('complete');
```

### 主な API

| メソッド | 説明 |
| --- | --- |
| `play(sound)` | 鳴らす。受け付けたら `true`。鳴らせない環境でも例外は投げない |
| `setTheme(theme)` | テーマを切り替える |
| `setVolume(0〜1)` / `setMuted(bool)` / `toggleMute()` | マスター音量とミュート |
| `setTweak(sound, tweak, theme?)` / `resetTweak(sound)` / `resetAllTweaks()` | 音の調整 |
| `exportPreset()` / `importPreset(json)` | 調整内容の書き出しと読み込み |
| `stopAll()` | 鳴っている音をフェードして止める |
| `unlock()` | 最初の操作で呼ぶと 1 音目の遅れを減らせる（任意） |
| `on('play' \| 'change', fn)` | 再生や設定変更を監視する。戻り値を呼ぶと解除 |
| `createAnalyser()` | 出力を観測する `AnalyserNode` を作る |
| `dispose()` | `AudioContext` を閉じる |

## 効果音の一覧

| カテゴリ | 名前 |
| --- | --- |
| クリック・タップ | `buttonPrimary` `buttonSecondary` `softTap` `mechKey` |
| トグル・スイッチ | `toggleOn` `toggleOff` `checkboxOn` `checkboxOff` `tabSwitch` |
| フィードバック | `success` `complete` `warning` `error` `correct` `incorrect` |
| 通知・アラート | `message` `mention` `reminder` `badge` |
| モーダル・遷移 | `popupOpen` `popupClose` `drawerOpen` `drawerClose` `swipe` `zoomIn` `zoomOut` `expand` `collapse` |
| アニメーション | `appear` `vanish` `slideIn` `slideOut` `popIn` `popOut` `dropIn` `flip` `pulse` `heartbeat` `bounce` `shake` `jelly` `flash` `tada` `draw` |
| ドラッグ＆ドロップ | `pickup` `drop` `snap` `trash` |
| 選択・入力 | `select` `increase` `decrease` `limit` `reorder` |
| 書類・手続き | `stamp` `reject` `pageTurn` `attach` `send` |
| 撮影・計時 | `shutter` `recordStart` `recordStop` `timerTick` `timerEnd` |
| 接続・システム | `startup` `shutdown` `connect` `disconnect` `lock` `unlock` `refresh` |
| 通話・音声 | `callIncoming` `callEnd` `voiceStart` `voiceStop` `mute` `unmute` |
| 買い物 | `cartAdd` `cartRemove` |
| お祝い・達成 | `favorite` `payment` `levelUp` |
| その他 | `hover` `typing` `copy` `loaded` `undo` |

「アニメーション」の音は、着地・跳ね返り・点滅の拍を [Glyphlet](https://github.com/Nagatani/Glyphlet) の動きのプリセット（既定の長さ）に合わせてあります。動きと同時に `play()` を呼んでください。長さを変えた動きには、`setTweak()` の `decay` ではなく、拍のない `appear` や `slideIn` が合います。

## テーマの一覧

| 名前 | 印象 | 合いそうな画面 |
| --- | --- | --- |
| `modern` | 丸く、短く、控えめ | 一般的な Web アプリ |
| `organic` | 木・竹・水滴 | 暮らし、学び、読みもの |
| `retro` | 8 bit ゲーム機 | ゲーム、遊びのある画面 |
| `cyberpunk` | 鋭く、金属的 | 開発者向け、配信、近未来の演出 |
| `felt` | 弱音ペダルを踏んだピアノ | 落ち着いた業務画面、医療、夜間の利用 |
| `mechanical` | タイプライター、錠前、小さなベル | 帳票、受付、計測、道具らしい画面 |
| `wa` | 琴、鼓、木魚、拍子木、鈴 | 和菓子や旅館、伝統行事、文化施設 |
| `crystal` | グラス、風鈴、オルゴール、氷 | 美容、宝飾、贈りもの、静かな演出 |
| `vintage` | 黒電話、プッシュホン、昭和の家電 | レトロな企画、電話や受付、クイズ |
| `dream` | 丸いアナログシンセと、こだま | 睡眠、瞑想、音楽、創作 |

## 開発

| コマンド | 内容 |
| --- | --- |
| `npm run build` | 型チェックと本番ビルド |
| `npm test` | 単体テスト（Vitest） |
| `npm run test:e2e` | Chrome でプレイグラウンドを操作するテスト |
| `npm run audit:audio` | Chrome で全 860 音の音量・ノイズ・音割れ・ノードの解放漏れを検査（`-- --verbose` で詳細） |
| `npm run calibrate` | 音量の補正値 `levels.ts` を測り直す |

下の 3 つにはインストール済みの Google Chrome を使います。Edge を使う場合は `PLUCKLET_BROWSER=msedge` を指定してください。

音を変えるときは `src/sound-engine/themes/` のレシピを編集し、`npm run calibrate` で音量を揃えてから `npm run audit:audio` で確認します。
`main` に入った変更は、CI の検査をすべて通ると GitHub Pages へ自動で公開されます。

設計と音作りの方針は [DESIGN.md](DESIGN.md) にまとめています。

## ライセンス

[MIT](LICENSE)
