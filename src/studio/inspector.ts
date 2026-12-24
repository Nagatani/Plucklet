import { baseFrequency, isDefaultTweak, RECIPES, SOUNDS, type SoundId, sounds, type Tweak, TWEAK_RANGES } from '../sound-engine';
import { h } from './dom';
import { codeFor, savePreset, saveWav } from './export';
import { formatHz, formatMs, THEME_META } from './meta';
import { getSelected, onSelect } from './state';
import { toast } from './toast';

interface Param {
  key: keyof Tweak;
  label: string;
  /** 比率で動く値は対数スライダーにする（1 オクターブが同じ幅になる） */
  log: boolean;
  format: (sound: SoundId) => string;
}

const PARAMS: readonly Param[] = [
  {
    key: 'pitch',
    label: 'ベース周波数',
    log: true,
    format: (sound) => formatHz(baseFrequency(RECIPES[sounds.theme][sound]) * sounds.getTweak(sound).pitch),
  },
  { key: 'decay', label: '長さ（ディケイ）', log: true, format: (sound) => formatMs(sounds.resolve(sound).duration) },
  { key: 'cutoff', label: 'フィルタカットオフ', log: true, format: (sound) => formatHz(sounds.resolve(sound).cutoff) },
  { key: 'volume', label: '音量', log: false, format: (sound) => `${Math.round(sounds.getTweak(sound).volume * 100)}%` },
];

const button = (text: string, className: string, run: () => void) =>
  h('button', { text, class: `btn ${className}`, attrs: { type: 'button' }, on: { click: run } });

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** 微調整をまとめて変える操作を行い、元に戻す手段つきで知らせる */
function withUndo(title: string, change: () => void): void {
  const before = sounds.exportPreset();
  change();
  toast({ title, action: { label: '元に戻す', run: () => sounds.importPreset(before) } });
}

async function copyCode(): Promise<void> {
  try {
    await navigator.clipboard.writeText(codeFor(getSelected()));
    sounds.play('copy');
    toast({ title: 'TypeScript をコピーしました', body: `${SOUNDS[getSelected()].label}（${THEME_META[sounds.theme].label}）` });
  } catch {
    sounds.play('error');
    toast({ title: 'コピーできませんでした', body: 'ブラウザのクリップボード権限を確認してください', tone: 'error' });
  }
}

async function exportWav(): Promise<void> {
  try {
    toast({ title: 'WAV を保存しました', body: await saveWav(getSelected()) });
  } catch (error) {
    sounds.play('error');
    toast({ title: 'WAV を作成できませんでした', body: messageOf(error), tone: 'error' });
  }
}

export function createInspector(): HTMLElement {
  const title = h('h2');
  const subtitle = h('p', { class: 'muted' });
  const reset = button('初期値に戻す', 'btn-small', () => {
    sounds.resetTweak(getSelected());
    sounds.play(getSelected());
  });

  const rows = PARAMS.map((param) => {
    const { min, max } = TWEAK_RANGES[param.key];
    const toSlider = param.log ? Math.log2 : (value: number) => value;
    const fromSlider = param.log ? (value: number) => 2 ** value : (value: number) => value;
    const value = h('output', { class: 'mono', attrs: { for: `param-${param.key}` } });
    const input = h('input', {
      attrs: { type: 'range', id: `param-${param.key}`, min: toSlider(min), max: toSlider(max), step: 'any' },
      on: {
        input: () => {
          // 初期値の近くでは吸着させ、手で元に戻しやすくする
          const raw = fromSlider(input.valueAsNumber);
          sounds.setTweak(getSelected(), { [param.key]: Math.abs(raw - 1) < 0.02 ? 1 : raw });
        },
        change: () => sounds.play(getSelected()),
        keydown: (event) => {
          // step="any" のままだとキー操作の幅がブラウザ任せになるため、自前で刻む
          const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const current = toSlider(Math.max(min, sounds.getTweak(getSelected())[param.key]) || min);
          const next = fromSlider(current + step * (param.log ? 1 / 12 : 0.05));
          sounds.setTweak(getSelected(), { [param.key]: Math.abs(next - 1) < 0.02 ? 1 : next });
          sounds.play(getSelected());
        },
      },
    });
    const sync = () => {
      const position = toSlider(sounds.getTweak(getSelected())[param.key]);
      input.value = String(position);
      input.style.setProperty('--fill', `${((position - toSlider(min)) / (toSlider(max) - toSlider(min))) * 100}%`);
      value.textContent = param.format(getSelected());
      input.setAttribute('aria-valuetext', value.textContent);
    };
    const element = h('div', { class: 'param' }, h('label', { text: param.label, attrs: { for: input.id } }), value, input);
    return { element, sync };
  });

  const file = h('input', {
    attrs: { type: 'file', accept: '.json,application/json', hidden: true },
    on: {
      change: async () => {
        const chosen = file.files?.[0];
        file.value = ''; // 同じファイルを続けて選んでも change が起きるようにする
        if (!chosen) return;
        try {
          const text = await chosen.text();
          withUndo('プリセットを読み込みました', () => sounds.importPreset(text));
          sounds.play('success');
        } catch (error) {
          sounds.play('error');
          toast({ title: 'プリセットを読み込めませんでした', body: messageOf(error), tone: 'error' });
        }
      },
    },
  });

  const sync = () => {
    const sound = getSelected();
    title.textContent = SOUNDS[sound].label;
    subtitle.textContent = `${THEME_META[sounds.theme].label} / ${sound}`;
    reset.disabled = isDefaultTweak(sounds.getTweak(sound));
    for (const row of rows) row.sync();
  };
  sounds.on('change', sync);
  onSelect(sync);
  sync();

  return h(
    'div',
    { class: 'inspector' },
    h('div', { class: 'inspector-head' }, h('div', {}, title, subtitle), button('再生', 'btn-primary', () => sounds.play(getSelected()))),
    h('div', { class: 'params' }, ...rows.map((row) => row.element)),
    reset,
    h('h3', { text: 'この音を書き出す' }),
    h('div', { class: 'actions' }, button('TypeScript をコピー', '', () => void copyCode()), button('WAV を保存', '', () => void exportWav())),
    h('h3', { text: '調整内容をまとめて管理' }),
    h(
      'div',
      { class: 'actions' },
      button('JSON を書き出す', '', () => toast({ title: 'プリセットを保存しました', body: savePreset() })),
      button('JSON を読み込む', '', () => file.click()),
    ),
    button('全テーマの調整を消す', 'btn-small', () => withUndo('すべて初期値に戻しました', () => sounds.resetAllTweaks())),
    file,
  );
}
