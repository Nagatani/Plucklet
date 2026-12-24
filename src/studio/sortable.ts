import { sounds } from '../sound-engine';
import { h } from './dom';
import { toast } from './toast';

/** ドラッグで並べ替え、ゴミ箱で削除できるリスト。キーボードでは ↑↓ で移動、Delete で削除 */
export function createSortable(names: readonly string[]): HTMLElement {
  const list = h('ul', { class: 'sortable' });
  const trash = h('div', { class: 'trash', text: 'ここへドラッグして削除' });

  const remove = (item: HTMLElement) => {
    const next = item.nextSibling;
    const neighbor = (item.nextElementSibling ?? item.previousElementSibling) as HTMLElement | null;
    const hadFocus = item === document.activeElement;
    item.remove();
    if (hadFocus) neighbor?.focus();
    sounds.play('trash');
    toast({
      title: `${item.textContent} を削除しました`,
      action: {
        label: '元に戻す',
        run: () => {
          list.insertBefore(item, next?.parentNode === list ? next : null);
          sounds.play('undo');
        },
      },
    });
  };

  const startDrag = (item: HTMLElement, down: PointerEvent) => {
    if (down.button !== 0) return;
    item.setPointerCapture(down.pointerId);
    item.classList.add('is-dragging');
    sounds.play('pickup');
    let originX = down.clientX;
    let originY = down.clientY;
    let overTrash = false;

    const move = (event: PointerEvent) => {
      const bin = trash.getBoundingClientRect();
      const nowOver = event.clientX >= bin.left && event.clientX <= bin.right && event.clientY >= bin.top && event.clientY <= bin.bottom;
      if (nowOver && !overTrash) sounds.play('snap');
      overTrash = nowOver;
      trash.classList.toggle('is-over', overTrash);

      const offset = event.clientY - originY;
      const previous = item.previousElementSibling as HTMLElement | null;
      const next = item.nextElementSibling as HTMLElement | null;
      const top = item.offsetTop;
      if (!overTrash && previous && offset < -previous.offsetHeight / 2) previous.before(item);
      else if (!overTrash && next && offset > next.offsetHeight / 2) next.after(item);
      if (item.offsetTop !== top) {
        // 並びが変わった分だけ基準点をずらし、指の下に留める
        originY += item.offsetTop - top;
        if (!item.hasPointerCapture(event.pointerId)) item.setPointerCapture(event.pointerId);
        sounds.play('snap');
      }
      item.style.transform = `translate(${event.clientX - originX}px, ${event.clientY - originY}px)`;
    };
    const end = (event: PointerEvent) => {
      item.removeEventListener('pointermove', move);
      item.removeEventListener('pointerup', end);
      item.removeEventListener('pointercancel', end);
      item.classList.remove('is-dragging');
      item.style.transform = '';
      trash.classList.remove('is-over');
      if (overTrash && event.type === 'pointerup') remove(item);
      else sounds.play('drop');
    };
    item.addEventListener('pointermove', move);
    item.addEventListener('pointerup', end);
    item.addEventListener('pointercancel', end);
  };

  for (const name of names) {
    const item = h('li', {
      text: name,
      attrs: { tabindex: 0, 'aria-keyshortcuts': 'ArrowUp ArrowDown Delete' },
      on: {
        pointerdown: (event) => startDrag(item, event),
        keydown: (event) => {
          const sibling = event.key === 'ArrowUp' ? item.previousElementSibling : event.key === 'ArrowDown' ? item.nextElementSibling : null;
          if (event.key === 'Delete' || event.key === 'Backspace') remove(item);
          else if (sibling) {
            if (event.key === 'ArrowUp') sibling.before(item);
            else sibling.after(item);
            item.focus();
            sounds.play('snap');
          } else if (!event.key.startsWith('Arrow')) return;
          event.preventDefault();
        },
      },
    });
    list.append(item);
  }
  return h('div', { class: 'stack' }, list, trash, h('p', { class: 'hint', text: 'キーボードでは ↑ ↓ で移動、Delete で削除できます。' }));
}
