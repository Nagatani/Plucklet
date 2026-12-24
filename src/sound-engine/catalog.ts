export const THEMES = ['modern', 'organic', 'retro', 'cyberpunk'] as const;
export type ThemeName = (typeof THEMES)[number];

export const CATEGORIES = [
  { id: 'click', label: 'クリック・タップ' },
  { id: 'toggle', label: 'トグル・スイッチ' },
  { id: 'feedback', label: 'フィードバック' },
  { id: 'notification', label: '通知・アラート' },
  { id: 'transition', label: 'モーダル・遷移' },
  { id: 'drag', label: 'ドラッグ＆ドロップ' },
  { id: 'misc', label: 'その他' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** 音量の目標を決める役割（DESIGN.md §5） */
export type LoudnessRole = 'whisper' | 'frequent' | 'action' | 'notice' | 'triumph';

const define = <const T extends Record<string, { label: string; category: CategoryId; role: LoudnessRole }>>(t: T) => t;

export const SOUNDS = define({
  buttonPrimary: { label: 'プライマリボタン', category: 'click', role: 'action' },
  buttonSecondary: { label: 'セカンダリボタン', category: 'click', role: 'action' },
  softTap: { label: 'ソフトタップ', category: 'click', role: 'frequent' },
  mechKey: { label: 'メカニカルキー', category: 'click', role: 'action' },

  toggleOn: { label: 'スイッチ ON', category: 'toggle', role: 'action' },
  toggleOff: { label: 'スイッチ OFF', category: 'toggle', role: 'action' },
  checkboxOn: { label: 'チェックを入れる', category: 'toggle', role: 'action' },
  checkboxOff: { label: 'チェックを外す', category: 'toggle', role: 'action' },
  tabSwitch: { label: 'タブ切り替え', category: 'toggle', role: 'action' },

  success: { label: '成功', category: 'feedback', role: 'notice' },
  complete: { label: '完了', category: 'feedback', role: 'triumph' },
  warning: { label: '警告', category: 'feedback', role: 'notice' },
  error: { label: 'エラー', category: 'feedback', role: 'notice' },

  message: { label: 'メッセージ受信', category: 'notification', role: 'notice' },
  mention: { label: 'メンション', category: 'notification', role: 'notice' },
  reminder: { label: 'リマインダー', category: 'notification', role: 'notice' },
  badge: { label: 'バッジ点灯', category: 'notification', role: 'action' },

  popupOpen: { label: 'ポップアップを開く', category: 'transition', role: 'action' },
  popupClose: { label: 'ポップアップを閉じる', category: 'transition', role: 'action' },
  drawerOpen: { label: 'ドロワーを開く', category: 'transition', role: 'action' },
  drawerClose: { label: 'ドロワーを閉じる', category: 'transition', role: 'action' },
  swipe: { label: 'スワイプ・ページ送り', category: 'transition', role: 'action' },

  pickup: { label: 'つかむ', category: 'drag', role: 'action' },
  drop: { label: '置く', category: 'drag', role: 'action' },
  snap: { label: '吸着', category: 'drag', role: 'action' },
  trash: { label: 'ゴミ箱へ削除', category: 'drag', role: 'action' },

  hover: { label: 'ホバー', category: 'misc', role: 'whisper' },
  typing: { label: 'タイピング', category: 'misc', role: 'frequent' },
  copy: { label: 'コピー完了', category: 'misc', role: 'action' },
  loaded: { label: 'ローディング完了', category: 'misc', role: 'notice' },
  undo: { label: '元に戻す', category: 'misc', role: 'action' },
});
export type SoundId = keyof typeof SOUNDS;

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

export const isThemeName = (value: unknown): value is ThemeName => (THEMES as readonly unknown[]).includes(value);

export const isSoundId = (value: unknown): value is SoundId => typeof value === 'string' && Object.hasOwn(SOUNDS, value);
