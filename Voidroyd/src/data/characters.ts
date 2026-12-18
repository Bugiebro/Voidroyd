import type { CharacterStats } from '../game/types.ts';
import { CHARACTER_ORDER, CHARACTER_STATS } from '../game/constants.ts';

export const CHARACTER_CARDS: CharacterStats[] = CHARACTER_ORDER.map((id) => CHARACTER_STATS[id]);
