import './styles.css';
import { sounds } from '../sound-engine';
import { createDemo } from './demo';
import { h, tabs } from './dom';
import { createHeader } from './header';
import { createInspector } from './inspector';
import { installShortcuts } from './shortcuts';
import { createSoundboard } from './soundboard';
import { persistSettings } from './state';
import { toastRegion } from './toast';
import { createVisualizer } from './visualizer';

persistSettings();

const board = h('div', {}, createSoundboard());
const demo = h('div', {}, createDemo());
const nav = tabs(
  '表示の切り替え',
  [
    { id: 'board', label: 'サウンドボード', panel: board },
    { id: 'demo', label: '実用テスト', panel: demo },
  ],
  'view-tabs',
  () => sounds.play('tabSwitch'),
);

document.querySelector('#app')!.append(
  createHeader(),
  h(
    'div',
    { class: 'layout' },
    h('main', {}, nav, board, demo),
    h('aside', { attrs: { 'aria-label': '選択中の音' } }, createVisualizer(), createInspector()),
  ),
  toastRegion(),
);
installShortcuts();
// 最初の操作で AudioContext を起こしておき、1 音目の遅れをなくす
addEventListener('pointerdown', () => void sounds.unlock(), { once: true, capture: true });
