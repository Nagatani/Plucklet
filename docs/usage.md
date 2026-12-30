# Plucklet の使い方

自分のプロジェクトに入れるときの選び方と、注意事項です。API と音の一覧は [README](../README.md) にあります。

## 入れ方を選ぶ

| したいこと | 入れ方 |
| --- | --- |
| 1〜2 音だけ欲しい | [プレイグラウンド](https://nagatani.github.io/Plucklet/)の「TypeScript をコピー」 |
| 複数の音やテーマを使う | `src/sound-engine/` をコピーする |
| Web 以外で使う | プレイグラウンドの「WAV を保存」 |
| UI 部品の操作に音を付ける | [Letforge の CLI](#letforge-の-cli-で入れる) を使う |

npm には公開していません。`npm install plucklet` は使わないでください。

## フォルダをコピーする

導入先のプロジェクトのルートで実行します。`../Plucklet` は、このリポジトリの場所に置き換えてください。

```sh
cp -R ../Plucklet/src/sound-engine src/
```

- **フォルダごとコピーしてください。** `themes/` や `levels.ts`（音量の補正値）が欠けると動きません。
- すでに `src/sound-engine/` があるときは、先に消してからコピーします。残したままだと、前の版だけにあったファイルが混ざります。
- TypeScript のままなので、Vite などのビルドが必要です。
- 全テーマを含み、ビルド後は約 160 kB（gzip 約 38 kB）です。1〜2 音なら、プレイグラウンドからコピーするほうが軽くなります。
- 音の調整は、コピーしたファイルを編集せず、`setTweak()` か `importPreset()` で行います。更新しても残ります。

更新するときは、フォルダを消してコピーし直します。どの版を入れたかは記録されないので、コピー元のコミットを控えておいてください。

## Letforge の CLI で入れる

[CLI](https://github.com/Nagatani/Letforge/blob/main/packages/cli/README.md) の `--with-sound` は、エンジンをコピーし、部品の操作に音をつなぎます。以下の `letforge` は `npx <CLI の URL>` のことです。

```sh
letforge add button switch modal --with-sound
```

```tsx
import { Button, useLetforge } from './letforge';

<Button sound="trash">削除</Button>   {/* 音を変える */}
<Button sound={false}>無音</Button>

const { play, update, toggleMute } = useLetforge();
play('success');
update({ sound: 'felt', volume: 0.5 });
```

- **音が付くのは、`--with-sound` と一緒に書いた部品だけです（React 版）。** 前に入れた部品にも付けるには、もう一度指定します。
- **音量・ミュート・テーマは、Letforge の側で変えます。** `sound-engine` の `setVolume()` などを直接呼んでも、Letforge の設定で上書きされます。
- `play()` も `useLetforge()` のものを使います。同時に起きた操作の音と重ならず、1 つにまとまります。
- 音の微調整は、`import { sounds } from './letforge/sound-engine'` の `sounds.setTweak()` でできます。
- 別に `src/sound-engine/` をコピーすると、エンジンが 2 つになり、音量やミュートが連動しません。
- エンジンは一式が入ります。使う音だけを選んでコピーすることはできません。テーマを 1 つに固定するなら `--single-preset` で減らせますが、**ほかのテーマに切り替えると例外になります。**

`npx` のキャッシュや上書きの規則など、CLI に共通の注意は [CLI の注意事項](https://github.com/Nagatani/Letforge/blob/main/docs/cli.md) にあります。

## 使うときの注意

### 鳴らないことを前提にする

- ページを開いてから最初の操作があるまで、音は鳴りません。読み込み直後の `startup` などは、クリックのあとに鳴らしてください。
- 端末の消音設定や、ブラウザのタブのミュートでも鳴りません。
- **大事なことを、音だけで知らせないでください。** エラーや完了は、必ず画面にも出します。
- `play()` の `true` は「受け付けた」という意味です。実際に聞こえたかどうかは分かりません。

### 使いすぎない

- 音を切る手段を用意し、選んだ設定を覚えておきます。エンジンは設定を保存しません。

  ```ts
  import { setMuted } from './sound-engine';

  setMuted(localStorage.getItem('muted') === '1');

  function changeMuted(muted: boolean) {
    setMuted(muted);
    localStorage.setItem('muted', muted ? '1' : '0');
  }
  ```

- `hover` や `typing` は回数が多く、うるさく感じられやすい音です。既定では切っておくことをお勧めします。
- 同じ音は、20 ミリ秒以内に重ねて鳴りません。同時に鳴るのは 16 音までで、超えると古い音から止まります（`maxVoices` で変更）。

### サーバー側とテスト

- サーバー側で読み込んでも誤りになりません。`AudioContext` がない環境では、`play()` は `false` を返すだけです。
- テストで音を確かめるときは、`sounds.on('play', …)` で記録するか、`play` を差し替えます。`play` のイベントは、`AudioContext` のない環境では起きません。

### エンジンを自分で作るとき

- `new SoundEngine()` は、画面を描くたびに作らないでください。ブラウザが同時に持てる `AudioContext` の数には限りがあります。モジュールの一番上で 1 つだけ作ります。
- 使い終わったら `dispose()` を呼びます。

### 誤った値を渡したとき

| 呼び出し | 動き |
| --- | --- |
| `play('ない名前')` | `false` を返す |
| `setTheme('ない名前')` | `RangeError` になる |
| `setVolume(2)` | 0〜1 に丸める |
| `importPreset(壊れた JSON)` | 例外になる。今の設定は変わらない |

保存しておいた値を `setTheme()` に渡すときは、`isThemeName()` で確かめてください。利用者が選んだファイルを読む `importPreset()` は、`try` で囲みます。

## 困ったとき

| 症状 | 確かめること |
| --- | --- |
| まったく鳴らない | クリックのあとに呼んでいるか。ミュート、音量、端末の消音設定 |
| 最初の 1 音だけ遅れる | 最初の操作で `sounds.unlock()` を呼ぶ |
| 続けて呼ぶと抜ける | 同じ音の間隔が 20 ミリ秒より短い |
| 音量の設定が元に戻る | CLI で入れたなら、`update({ volume })` を使う |
| 一部の部品だけ鳴らない | CLI で、その部品を `--with-sound` と一緒に指定したか |
