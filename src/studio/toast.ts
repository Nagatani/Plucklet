import { h } from './dom';

const region = h('div', { class: 'toasts', attrs: { role: 'status', 'aria-live': 'polite' } });
const MAX_TOASTS = 4;

export const toastRegion = (): HTMLElement => region;

export interface ToastOptions {
  title: string;
  body?: string;
  tone?: 'info' | 'warning' | 'error';
  action?: { label: string; run: () => void };
}

export function toast({ title, body, tone = 'info', action }: ToastOptions): void {
  const element = h(
    'div',
    { class: `toast toast-${tone}` },
    h('div', { class: 'toast-text' }, h('strong', { text: title }), body ? h('p', { text: body }) : null),
    action &&
      h('button', {
        text: action.label,
        class: 'btn btn-small',
        attrs: { type: 'button' },
        on: {
          click: () => {
            action.run();
            element.remove();
          },
        },
      }),
  );
  region.append(element);
  while (region.childElementCount > MAX_TOASTS) region.firstElementChild?.remove();

  // 操作ボタンつきは読んで押す時間が要るので長めに出し、触れている間は消さない
  const lifetime = action ? 8000 : 3600;
  let timer = window.setTimeout(() => element.remove(), lifetime);
  const hold = () => clearTimeout(timer);
  const release = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => element.remove(), lifetime);
  };
  element.addEventListener('pointerenter', hold);
  element.addEventListener('pointerleave', release);
  element.addEventListener('focusin', hold);
  element.addEventListener('focusout', release);
}
