import { sounds, THEMES } from '../sound-engine';
import { switchTheme } from './header';
import { SOUND_OF_KEY } from './meta';
import { audition } from './soundboard';
import { getSelected } from './state';

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button])'));

export function installShortcuts(): void {
  document.addEventListener('keydown', (event) => {
    if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.defaultPrevented || isTyping(event.target) || document.querySelector('dialog[open]')) return;

    if (event.shiftKey) {
      // Shift を押すと event.key は記号になるため、物理キーで判定する
      const digit = Number(/^Digit(\d)$/.exec(event.code)?.[1]);
      const theme = THEMES[digit === 0 ? 9 : digit - 1];
      if (theme) switchTheme(theme);
      return;
    }
    const key = event.key.toLowerCase();
    const sound = SOUND_OF_KEY.get(key);
    if (sound) audition(sound);
    else if (key === 'm') sounds.toggleMute();
    else if (key === ' ' && event.target === document.body) {
      event.preventDefault();
      sounds.play(getSelected());
    }
  });
}
