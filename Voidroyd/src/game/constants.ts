import type { CharacterId, CharacterStats } from './types.ts';

export const TILE_SIZE = 32;
export const ARENA_HALF_WIDTH = 960;
export const PLAYER_WIDTH = 24;
export const PLAYER_HEIGHT = 38;

export const TARGET_ROUND_WINS = 5;
export const BASE_HP = 12;
export const PVP_GRACE_SECONDS = 5;
export const VOID_TRIGGER_SECONDS = 15;
export const VOID_INITIAL_Y = 520;
export const VOID_BASE_RISE_SPEED = 18;
export const VOID_MAX_RISE_SPEED = 42;

export const GRAVITY = 1480;
export const MAX_FALL_SPEED = 780;
export const JUMP_VELOCITY = -575;
export const AIR_JUMP_VELOCITY = -530;
export const COYOTE_TIME = 0.11;

// Matched to the ~112px apex height of a standard jump (575^2 / (2 * 1480) ≈ 111.7px)
export const JUMP_APEX_HEIGHT = Math.round((JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY));
export const PUNCH_COOLDOWN = 0.34;
export const PUNCH_RANGE = JUMP_APEX_HEIGHT;
export const PUNCH_BASE_DAMAGE = 1;
export const PUNCH_BASE_KNOCKBACK = 430;

export const BOMB_COOLDOWN = 5.2;
export const BOMB_CHARGE_DURATION = 0.85;
export const BOMB_GRAVITY_FACTOR = 0.72;
export const BUILD_REACH = 180;
export const RUNE_SPIN_COST = 2;
export const MAX_BLOCKS_CARRY = 40;
export const PLAYER_BLOCK_HP = 4;

export const CHARACTER_STATS: Record<CharacterId, CharacterStats> = {
  cleric: {
    id: 'cleric',
    name: 'Cleric',
    role: 'Void-Ward Guardian',
    abilityName: 'Divine Sanctuary',
    abilityDesc:
      'Become invulnerable for 5s—also prevents Void death and launches you high back into the air if you fall into the Void.',
    passiveDesc: 'Void Grace: must touch the Void twice per round to die from it.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 295,
    knockbackResist: 0,
    damageResist: 0,
    startBlocks: 16,
    startShards: 1,
    startArmor: 0,
    runeLuckBonus: 0,
    color: '#F8FAFC',
    accentColor: '#F59E0B',
  },
  knight: {
    id: 'knight',
    name: 'Knight',
    role: 'Armored Vanguard',
    abilityName: 'Iron Surge',
    abilityDesc: 'Empower punches and bombs with +60% knockback for 7 seconds.',
    passiveDesc: '35% damage resistance, 35% knockback resistance, and +2 Armor every round.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 278,
    knockbackResist: 0.35,
    damageResist: 0.35,
    startBlocks: 16,
    startShards: 1,
    startArmor: 2,
    runeLuckBonus: 0,
    color: '#3B82F6',
    accentColor: '#93C5FD',
  },
  merchant: {
    id: 'merchant',
    name: 'Merchant',
    role: 'Rune Fortune Seeker',
    abilityName: 'Shard Toss',
    abilityDesc:
      'Throw a crystal shard projectile that deals 2 damage and heavy knockback (costs 2 Shards, 5s CD).',
    passiveDesc: 'Receives +1 Shard every 7s, +100% Rare/Legendary Rune luck, +6 starting blocks.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 304,
    knockbackResist: 0,
    damageResist: 0,
    startBlocks: 22,
    startShards: 3,
    startArmor: 0,
    runeLuckBonus: 1.0,
    color: '#10B981',
    accentColor: '#FBBF24',
  },
  scout: {
    id: 'scout',
    name: 'Scout',
    role: 'Phantom Acrobat',
    abilityName: 'Phantom Cloak',
    abilityDesc:
      'Turn invisible for 5s when out of combat (breaks if you attack, take damage, or spin a Rune).',
    passiveDesc: '3 total jumps (+1 extra mid-air jump) and +14% movement speed.',
    baseHp: BASE_HP,
    baseJumps: 3,
    moveSpeed: 336,
    knockbackResist: 0,
    damageResist: 0,
    startBlocks: 16,
    startShards: 1,
    startArmor: 0,
    runeLuckBonus: 0,
    color: '#EF4444',
    accentColor: '#FCA5A5',
  },
};

export const CHARACTER_ORDER: CharacterId[] = ['cleric', 'knight', 'merchant', 'scout'];
