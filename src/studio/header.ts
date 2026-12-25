import { sounds, THEMES, type ThemeName } from '../sound-engine';
import { h, svgPath } from './dom';
import { THEME_META } from './meta';
import { getSelected } from './state';

/** テーマを切り替え、選択中の音をそのテーマで鳴らして聴き比べやすくする */
export function switchTheme(theme: ThemeName): void {
  sounds.setTheme(theme);
  sounds.play(getSelected());
}

export function createHeader(): HTMLElement {
  const themeButtons = THEMES.map((theme, i) =>
    h(
      'button',
      {
        class: 'theme-button',
        attrs: { type: 'button', title: `${THEME_META[theme].note}（Shift+${(i + 1) % 10}）`, style: `--swatch: ${THEME_META[theme].accent}` },
        on: { click: () => switchTheme(theme) },
      },
      h('span', { class: 'swatch', attrs: { 'aria-hidden': true } }),
      THEME_META[theme].label,
    ),
  );

  const volume = h('input', {
    attrs: { type: 'range', min: 0, max: 100, 'aria-label': 'マスター音量' },
    on: {
      input: () => sounds.setVolume(volume.valueAsNumber / 100),
      change: () => sounds.play(getSelected()),
    },
  });
  const volumeValue = h('output', { class: 'mono' });
  const mute = h('button', {
    class: 'btn mute',
    attrs: { type: 'button', title: 'ミュート切り替え（M）' },
    on: { click: () => sounds.toggleMute() },
  });

  const sync = () => {
    const { accent } = THEME_META[sounds.theme];
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.dataset.theme = sounds.theme;
    themeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(THEMES[i] === sounds.theme)));
    const percent = Math.round(sounds.volume * 100);
    volume.value = String(percent);
    volume.style.setProperty('--fill', `${percent}%`);
    volumeValue.textContent = `${percent}%`;
    mute.textContent = sounds.muted ? 'ミュート中' : 'ミュート';
    mute.setAttribute('aria-pressed', String(sounds.muted));
  };
  sounds.on('change', sync);
  sync();

  return h(
    'header',
    { class: 'header' },
    h('h1', { class: 'wordmark' }, svgPath('0 0 40 24', 'M1 12h8c4 0 4-9 8-9s3 18 7 18 4-9 7-9h8', 'wordmark-icon'), 'Plucklet'),
    h('div', { class: 'theme-switch', attrs: { role: 'group', 'aria-label': 'サウンドテーマ' } }, ...themeButtons),
    h('div', { class: 'master' }, mute, volume, volumeValue),
  );
}
