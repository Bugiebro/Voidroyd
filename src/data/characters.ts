import type { CharacterId, CharacterStats } from '../game/types.ts';
import { CHARACTER_ORDER, CHARACTER_STATS } from '../game/constants.ts';

export interface CharacterUI extends CharacterStats {
  portraitUrl: string;
}

export const HERO_BANNER_URL = '/src/assets/images/skyforge_hero_arena_1797510857514.jpg';

export const CHARACTER_PORTRAITS: Record<CharacterId, string> = {
  cleric: '/src/assets/images/char_cleric_portrait_1797510856554.jpg',
  knight: '/src/assets/images/char_knight_portrait_1797510855117.jpg',
  merchant: '/src/assets/images/char_merchant_portrait_1797510856361.jpg',
  scout: '/src/assets/images/char_scout_portrait_1797510857068.jpg',
};

export const CHARACTER_CARDS: CharacterUI[] = CHARACTER_ORDER.map((id) => ({
  ...CHARACTER_STATS[id],
  portraitUrl: CHARACTER_PORTRAITS[id],
}));
