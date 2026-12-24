import { type SoundId, sounds } from '../sound-engine';
import { h, tabs } from './dom';
import { createSortable } from './sortable';
import { toast } from './toast';

const play = (sound: SoundId) => () => void sounds.play(sound);

const button = (text: string, className: string, run: () => void) =>
  h('button', { text, class: `btn ${className}`, attrs: { type: 'button' }, on: { click: run } });

const block = (title: string, ...children: HTMLElement[]) => h('section', { class: 'demo-block' }, h('h3', { text: title }), ...children);

function checkable(label: string, kind: 'switch' | 'checkbox', checked: boolean, on: SoundId, off: SoundId, changed?: (value: boolean) => void) {
  const input = h('input', {
    class: kind,
    attrs: { type: 'checkbox', role: kind === 'switch' ? 'switch' : undefined, checked },
    on: {
      change: () => {
        changed?.(input.checked);
        sounds.play(input.checked ? on : off);
      },
    },
  });
  return h('label', { class: 'check-row' }, h('span', { text: label }), input);
}

function createOverlay(kind: 'modal' | 'drawer', title: string, body: string): HTMLDialogElement {
  const closeSound: SoundId = kind === 'modal' ? 'popupClose' : 'drawerClose';
  const dialog = h(
    'dialog',
    {
      class: kind,
      attrs: { 'aria-label': title },
      on: {
        // Esc・ボタン・背景クリックのどれで閉じても、ここで 1 回だけ鳴る
        close: play(closeSound),
        click: (event) => {
          if (event.target === dialog) dialog.close();
        },
      },
    },
    h('div', { class: 'dialog-body' }, h('h3', { text: title }), h('p', { text: body }), button('閉じる', 'btn-primary', () => dialog.close())),
  );
  return dialog;
}

function createForm(): HTMLElement {
  const typing = { input: play('typing') };
  const name = h('input', { attrs: { type: 'text', id: 'demo-name', autocomplete: 'off', placeholder: '例: 山田 花子' }, on: typing });
  const email = h('input', {
    attrs: { type: 'email', id: 'demo-email', autocomplete: 'off', placeholder: 'name@example.com', 'aria-describedby': 'demo-email-error' },
    on: typing,
  });
  const problem = h('p', { class: 'field-error', attrs: { id: 'demo-email-error', role: 'alert' } });
  return h(
    'form',
    {
      class: 'demo-form',
      attrs: { novalidate: true },
      on: {
        submit: (event) => {
          event.preventDefault();
          const valid = email.value !== '' && email.validity.valid;
          email.setAttribute('aria-invalid', String(!valid));
          problem.textContent = valid ? '' : 'メールアドレスを name@example.com の形式で入力してください';
          if (!valid) {
            sounds.play('error');
            email.focus();
            return;
          }
          sounds.play('success');
          toast({ title: 'プロフィールを保存しました' });
        },
      },
    },
    h('label', { text: '名前', attrs: { for: 'demo-name' } }),
    name,
    h('label', { text: 'メールアドレス', attrs: { for: 'demo-email' } }),
    email,
    problem,
    h('button', { text: '保存する', class: 'btn btn-primary', attrs: { type: 'submit' } }),
  );
}

function createProgress(): HTMLElement {
  const bar = h('progress', { attrs: { max: 100, value: 0, 'aria-label': 'アップロードの進み具合' } });
  const start = button('アップロードを試す', '', () => {
    sounds.play('buttonPrimary');
    start.disabled = true;
    bar.value = 0;
    const timer = setInterval(() => {
      bar.value = Math.min(100, bar.value + 4 + Math.random() * 10);
      if (bar.value < 100) return;
      clearInterval(timer);
      start.disabled = false;
      sounds.play('loaded');
    }, 90);
  });
  return h('div', { class: 'stack' }, bar, start);
}

export function createDemo(): HTMLElement {
  const modal = createOverlay('modal', 'メンバーを招待', 'ポップアップの開閉音を確かめるための画面です。Esc キーや背景のクリックでも閉じます。');
  const drawer = createOverlay('drawer', '絞り込み', '横から出るドロワーの開閉音を確かめるための画面です。');
  let hoverEnabled = true;

  const notify = (sound: SoundId, title: string, body: string, tone?: 'warning' | 'error') =>
    button(title, '', () => {
      sounds.play(sound);
      toast({ title, body, ...(tone && { tone }) });
    });

  const slides = ['1 ページ目', '2 ページ目', '3 ページ目'];
  let page = 0;
  const pageLabel = h('output', { class: 'pager-label', text: slides[0]! });
  const turn = (step: number) => () => {
    page = (page + step + slides.length) % slides.length;
    pageLabel.textContent = slides[page]!;
    sounds.play('swipe');
  };

  const badge = h('span', { class: 'badge', text: '0', attrs: { hidden: true } });
  let unread = 0;

  const general = h(
    'div',
    { class: 'demo-grid' },
    block('フォーム', createForm()),
    block(
      'スイッチとチェックボックス',
      checkable('自動保存', 'switch', true, 'toggleOn', 'toggleOff'),
      checkable('オフラインで使う', 'switch', false, 'toggleOn', 'toggleOff'),
      checkable('この画面でホバー音を鳴らす', 'switch', true, 'toggleOn', 'toggleOff', (value) => (hoverEnabled = value)),
      checkable('利用規約に同意する', 'checkbox', false, 'checkboxOn', 'checkboxOff'),
      checkable('お知らせを受け取る', 'checkbox', true, 'checkboxOn', 'checkboxOff'),
    ),
    block(
      'ボタン',
      h(
        'div',
        { class: 'actions' },
        button('公開する', 'btn-primary', play('buttonPrimary')),
        button('下書きに戻す', '', play('buttonSecondary')),
        button('いいね', '', play('softTap')),
        button('リンクをコピー', '', play('copy')),
        button('元に戻す', '', play('undo')),
      ),
    ),
    block('読み込み', createProgress()),
  );

  const notifications = h(
    'div',
    { class: 'demo-grid' },
    block(
      'トースト通知',
      h(
        'div',
        { class: 'actions' },
        notify('message', '新着メッセージ', '佐藤さん: 資料を確認しました'),
        notify('mention', 'メンション', '鈴木さんがあなたをメンションしました'),
        notify('reminder', 'リマインダー', '10 分後に定例会議が始まります'),
        notify('complete', 'リリース完了', 'すべての工程が終わりました'),
        notify('warning', '容量の警告', '保存容量の 90% を使っています', 'warning'),
        notify('error', '送信失敗', 'ネットワーク接続を確認してください', 'error'),
      ),
    ),
    block(
      'バッジ',
      h(
        'div',
        { class: 'actions' },
        h('span', { class: 'inbox' }, '受信箱', badge),
        button('1 件増やす', '', () => {
          badge.textContent = String(++unread);
          badge.hidden = false;
          sounds.play('badge');
        }),
        button('既読にする', '', () => {
          unread = 0;
          badge.hidden = true;
          sounds.play('softTap');
        }),
      ),
    ),
  );

  const motion = h(
    'div',
    { class: 'demo-grid' },
    block(
      '開く・閉じる',
      h(
        'div',
        { class: 'actions' },
        button('ポップアップを開く', 'btn-primary', () => {
          modal.showModal();
          sounds.play('popupOpen');
        }),
        button('ドロワーを開く', '', () => {
          drawer.showModal();
          sounds.play('drawerOpen');
        }),
      ),
    ),
    block('ページ送り', h('div', { class: 'pager' }, button('前へ', '', turn(-1)), pageLabel, button('次へ', '', turn(1)))),
    block('並べ替えと削除', createSortable(['企画書.pdf', 'ロゴ案.png', '議事録.txt', '見積書.xlsx'])),
  );

  return h(
    'div',
    {
      class: 'demo',
      on: {
        pointerover: (event) => {
          if (!hoverEnabled || event.pointerType !== 'mouse') return;
          const target = (event.target as Element).closest('.btn');
          // ボタン内の子要素間の移動では鳴らさない
          if (target && !target.contains(event.relatedTarget as Node | null)) sounds.play('hover');
        },
      },
    },
    h('p', { class: 'muted', text: '実際の部品を操作して、音との相性を確かめられます。テーマや調整パネルの内容はここにもそのまま反映されます。' }),
    tabs(
      'デモの種類',
      [
        { id: 'demo-general', label: '入力', panel: general },
        { id: 'demo-notifications', label: '通知', panel: notifications },
        { id: 'demo-motion', label: '画面の動き', panel: motion },
      ],
      'demo-tabs',
      () => sounds.play('tabSwitch'),
    ),
    general,
    notifications,
    motion,
    modal,
    drawer,
  );
}
