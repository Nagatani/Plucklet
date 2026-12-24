type Child = Node | string | null | undefined | false;
type Handlers = { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };

interface Props {
  class?: string;
  text?: string;
  on?: Handlers;
  /** 属性。`false` / `undefined` は付けず、`true` は空文字で付ける */
  attrs?: Record<string, string | number | boolean | undefined>;
}

/** 要素を 1 つ作る。文字列は常にテキストとして扱い、HTML としては解釈しない */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (props.class) element.className = props.class;
  if (props.text !== undefined) element.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) {
    if (value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : String(value));
  }
  for (const [type, handler] of Object.entries(props.on ?? {})) {
    element.addEventListener(type, handler as EventListener);
  }
  element.append(...children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false));
  return element;
}

const SVG = 'http://www.w3.org/2000/svg';

export function svgPath(viewBox: string, d: string, className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'none');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

export interface Tab {
  id: string;
  label: string;
  panel: HTMLElement;
}

/** WAI-ARIA のタブパターン（矢印キー移動つき）。`onSelect` は利用者が切り替えたときだけ呼ばれる */
export function tabs(label: string, items: readonly Tab[], className: string, onSelect?: (id: string) => void): HTMLElement {
  const buttons = items.map(({ id, label: text, panel }, index) => {
    panel.id = `panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    return h('button', {
      text,
      attrs: { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': panel.id },
      on: { click: () => select(index, true) },
    });
  });
  let current = 0;
  const select = (index: number, byUser: boolean) => {
    const changed = index !== current;
    current = index;
    buttons.forEach((button, i) => {
      button.setAttribute('aria-selected', String(i === index));
      button.tabIndex = i === index ? 0 : -1;
      items[i]!.panel.hidden = i !== index;
    });
    if (byUser && changed) onSelect?.(items[index]!.id);
  };
  select(0, false);
  return h(
    'div',
    {
      class: className,
      attrs: { role: 'tablist', 'aria-label': label },
      on: {
        keydown: (event) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          select((current + step + items.length) % items.length, true);
          buttons[current]!.focus();
        },
      },
    },
    ...buttons,
  );
}
