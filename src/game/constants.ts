import type { CharacterId, CharacterStats } from './types.ts';

export const TILE_SIZE = 32;
export const ARENA_HALF_WIDTH = 960;
export const PLAYER_WIDTH = 24;
export const PLAYER_HEIGHT = 38;

export const TARGET_ROUND_WINS = 5;
export const BASE_HP = 12;
export const VOID_TRIGGER_SECONDS = 15;
export const VOID_INITIAL_Y = 520;
export const VOID_BASE_RISE_SPEED = 18;
export const VOID_MAX_RISE_SPEED = 42;

export const GRAVITY = 1480;
export const MAX_FALL_SPEED = 780;
export const JUMP_VELOCITY = -575;
export const AIR_JUMP_VELOCITY = -530;
export const COYOTE_TIME = 0.11;

export const PUNCH_COOLDOWN = 0.34;
export const PUNCH_RANGE = 58;
export const PUNCH_BASE_DAMAGE = 1;
export const PUNCH_BASE_KNOCKBACK = 430;

export const BOMB_COOLDOWN = 5.2;
export const BUILD_REACH = 180;
export const RUNE_SPIN_COST = 2;
export const MAX_BLOCKS_CARRY = 40;

export const CHARACTER_STATS: Record<CharacterId, CharacterStats> = {
  cleric: {
    id: 'cleric',
    name: 'Cleric',
    role: 'Radiant Sustainer',
    abilityName: 'Radiant Mend',
    abilityDesc: 'Heal +3 HP and emit a golden ward pulse that pushes nearby foes back.',
    passiveDesc: 'Starts with balanced jumps and steady arena sustain.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 295,
    knockbackResist: 0,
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
    abilityName: 'Aegis Bash',
    abilityDesc: 'Armored forward surge that knocks back enemies and shatters weak blocks.',
    passiveDesc: '+35% knockback resistance and +2 Armor shield every round.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 278,
    knockbackResist: 0.35,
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
    abilityName: 'Trade Wind',
    abilityDesc: 'Convert 2 blocks into +1 Rune Shard (or unleash a coin burst knockback).',
    passiveDesc: '+100% Rare/Legendary Rune luck, +6 starting blocks, +2 starting Shards.',
    baseHp: BASE_HP,
    baseJumps: 2,
    moveSpeed: 304,
    knockbackResist: 0,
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
    role: 'Skybound Acrobat',
    abilityName: 'Gale Dash',
    abilityDesc: 'Swift mid-air directional dash to cross wide gaps or recover from the Void.',
    passiveDesc: '+2 extra mid-air jumps (4 total jumps) and +14% movement speed.',
    baseHp: BASE_HP,
    baseJumps: 4,
    moveSpeed: 336,
    knockbackResist: 0,
    startBlocks: 16,
    startShards: 1,
    startArmor: 0,
    runeLuckBonus: 0,
    color: '#EF4444',
    accentColor: '#FCA5A5',
  },
};

export const CHARACTER_ORDER: CharacterId[] = ['cleric', 'knight', 'merchant', 'scout'];
