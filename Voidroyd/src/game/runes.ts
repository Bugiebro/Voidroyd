import type { CharacterId, RuneDef, RuneId } from './types.ts';
import { CHARACTER_STATS } from './constants.ts';

export const RUNES: Record<RuneId, RuneDef> = {
  vital_heart: {
    id: 'vital_heart',
    name: 'Vital Heart',
    rarity: 'common',
    shortDesc: '+3 Max HP & heal +3 HP',
    color: '#FB7185',
    maxStacks: 4,
  },
  regen_aura: {
    id: 'regen_aura',
    name: 'Regen Aura',
    rarity: 'rare',
    shortDesc: 'Regenerate +1 HP every 6s',
    color: '#34D399',
    maxStacks: 2,
  },
  titan_knuckles: {
    id: 'titan_knuckles',
    name: 'Titan Knuckles',
    rarity: 'rare',
    shortDesc: '+1 Punch Damage & +30% Knockback',
    color: '#F59E0B',
    maxStacks: 2,
  },
  sky_boots: {
    id: 'sky_boots',
    name: 'Sky Boots',
    rarity: 'common',
    shortDesc: '+1 Extra Jump & +14% Speed',
    color: '#38BDF8',
    maxStacks: 3,
  },
  masonry_kit: {
    id: 'masonry_kit',
    name: 'Masonry Kit',
    rarity: 'common',
    shortDesc: '+14 Blocks now & +6 Blocks each round',
    color: '#A78BFA',
    maxStacks: 3,
  },
  demolition_fuse: {
    id: 'demolition_fuse',
    name: 'Demolition Fuse',
    rarity: 'rare',
    shortDesc: '+1 Bomb Damage, wider blast, -30% cooldown',
    color: '#F97316',
    maxStacks: 2,
  },
  iron_bulwark: {
    id: 'iron_bulwark',
    name: 'Iron Bulwark',
    rarity: 'common',
    shortDesc: '+20% Knockback Resist & +2 Round Armor',
    color: '#94A3B8',
    maxStacks: 3,
  },
  vampiric_edge: {
    id: 'vampiric_edge',
    name: 'Vampiric Edge',
    rarity: 'legendary',
    shortDesc: 'Heal +3 HP on every Knockout',
    color: '#E11D48',
    maxStacks: 2,
  },
  tempest_fist: {
    id: 'tempest_fist',
    name: 'Tempest Fist',
    rarity: 'legendary',
    shortDesc: 'Punches fire wind shockwaves & +40% Knockback',
    color: '#06B6D4',
    maxStacks: 1,
  },
  phoenix_feather: {
    id: 'phoenix_feather',
    name: 'Phoenix Feather',
    rarity: 'legendary',
    shortDesc: 'Once per round, revive with 5 HP & sky launch',
    color: '#FBBF24',
    maxStacks: 1,
  },
};

export const RUNE_LIST: RuneDef[] = Object.values(RUNES);

export function countRune(runes: RuneId[], id: RuneId): number {
  let count = 0;
  for (let i = 0; i < runes.length; i++) {
    if (runes[i] === id) count++;
  }
  return count;
}

export function rollRuneForPlayer(
  character: CharacterId,
  existingRunes: RuneId[],
  rng: () => number = Math.random
): RuneDef {
  const luckBonus = CHARACTER_STATS[character].runeLuckBonus;
  const eligible = RUNE_LIST.filter(
    (rune) => countRune(existingRunes, rune.id) < rune.maxStacks
  );
  const pool = eligible.length > 0 ? eligible : [RUNES.vital_heart];

  let totalWeight = 0;
  const weights = pool.map((rune) => {
    let w = 10;
    if (rune.rarity === 'rare') {
      w = 5 * (1 + luckBonus * 1.1);
    } else if (rune.rarity === 'legendary') {
      w = 2 * (1 + luckBonus * 1.6);
    }
    totalWeight += w;
    return w;
  });

  let roll = rng() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      return pool[i];
    }
  }
  return pool[0];
}
