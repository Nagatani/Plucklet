import { CATEGORIES, isDefaultTweak, SOUND_IDS, SOUNDS, type SoundId, sounds, THEMES } from '../sound-engine';
import { h, svgPath } from './dom';
import { formatMs, KEY_OF } from './meta';
import { getSelected, onSelect, select } from './state';
import { WAVEFORM_VIEWBOX, waveformPath } from './waveform';

interface Card {
  root: HTMLButtonElement;
  waves: SVGSVGElement[];
  length: HTMLElement;
}

export function audition(sound: SoundId): void {
  select(sound);
  sounds.play(sound);
}

function createCard(id: SoundId): Card {
  const base = svgPath(WAVEFORM_VIEWBOX, '', 'wave');
  const played = svgPath(WAVEFORM_VIEWBOX, '', 'wave wave-played');
  const length = h('span', { class: 'mono card-length' });
  const key = KEY_OF[id];
  const root = h(
    'button',
    { class: 'card', attrs: { type: 'button', 'aria-keyshortcuts': key }, on: { click: () => audition(id) } },
    h('span', { class: 'card-head' }, h('span', { class: 'card-label', text: SOUNDS[id].label }), key && h('kbd', { text: key.toUpperCase() })),
    h('span', { class: 'card-wave' }, base, played),
    h('span', { class: 'card-foot' }, h('code', { text: id }), length),
  );
  return { root, waves: [base, played], length };
}

export function createSoundboard(): HTMLElement {
  const cards = new Map(SOUND_IDS.map((id) => [id, createCard(id)] as const));

  const drawWave = async (id: SoundId, card: Card) => {
    const { theme } = sounds;
    const { duration } = sounds.resolve(id);
    const tweak = JSON.stringify(sounds.getTweak(id));
    const path = await waveformPath(id, theme);
    // 描画を待つ間にテーマや調整が変わっていたら、新しい方の描画に任せる
    if (theme !== sounds.theme || tweak !== JSON.stringify(sounds.getTweak(id))) return;
    for (const wave of card.waves) wave.firstElementChild!.setAttribute('d', path);
    card.length.textContent = formatMs(duration);
  };
  const sync = () => {
    for (const [id, card] of cards) {
      card.root.classList.toggle('is-tweaked', !isDefaultTweak(sounds.getTweak(id)));
      void drawWave(id, card);
    }
  };
  const syncSelection = () => {
    for (const [id, card] of cards) card.root.setAttribute('aria-current', String(id === getSelected()));
  };

  let frame = 0;
  sounds.on('change', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(sync);
  });
  onSelect(syncSelection);
  sounds.on('play', ({ sound, duration }) => {
    const card = cards.get(sound)!;
    card.waves[1]!.animate(
      [
        { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.8 },
        { clipPath: 'inset(0 0 0 0)', opacity: 0 },
      ],
      { duration: Math.max(180, duration * 1250) },
    );
  });
  sync();
  syncSelection();

  return h(
    'div',
    { class: 'board' },
    ...CATEGORIES.map(({ id, label }) =>
      h(
        'section',
        { class: 'category', attrs: { 'aria-labelledby': `category-${id}` } },
        h('h2', { text: label, attrs: { id: `category-${id}` } }),
        h('div', { class: 'cards' }, ...SOUND_IDS.filter((sound) => SOUNDS[sound].category === id).map((sound) => cards.get(sound)!.root)),
      ),
    ),
    h('p', { class: 'hint' }, h('kbd', { text: 'Shift' }), ' + ', h('kbd', { text: '1' }), '〜', h('kbd', { text: String(THEMES.length) }), ' でテーマ切り替え、', h('kbd', { text: 'Space' }), ' で選択中の音を再生、', h('kbd', { text: 'M' }), ' でミュート'),
  );
}
