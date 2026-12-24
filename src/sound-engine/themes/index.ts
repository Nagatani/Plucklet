import type { SoundId, ThemeName } from '../catalog';
import type { Recipe } from '../types';
import { cyberpunk } from './cyberpunk';
import { felt } from './felt';
import { mechanical } from './mechanical';
import { modern } from './modern';
import { organic } from './organic';
import { retro } from './retro';

export const RECIPES: Readonly<Record<ThemeName, Readonly<Record<SoundId, Recipe>>>> = {
  modern,
  organic,
  retro,
  cyberpunk,
  felt,
  mechanical,
};
