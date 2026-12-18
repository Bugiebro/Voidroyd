export type CharacterId = 'cleric' | 'knight' | 'merchant' | 'scout';

export type RuneId =
  | 'vital_heart'
  | 'regen_aura'
  | 'titan_knuckles'
  | 'sky_boots'
  | 'masonry_kit'
  | 'demolition_fuse'
  | 'iron_bulwark'
  | 'vampiric_edge'
  | 'tempest_fist'
  | 'phoenix_feather';

export type RuneRarity = 'common' | 'rare' | 'legendary';

export interface RuneDef {
  id: RuneId;
  name: string;
  rarity: RuneRarity;
  shortDesc: string;
  color: string;
  maxStacks: number;
}

export interface CharacterStats {
  id: CharacterId;
  name: string;
  role: string;
  abilityName: string;
  abilityDesc: string;
  passiveDesc: string;
  baseHp: number;
  baseJumps: number;
  moveSpeed: number;
  knockbackResist: number;
  damageResist: number;
  startBlocks: number;
  startShards: number;
  startArmor: number;
  runeLuckBonus: number;
  color: string;
  accentColor: string;
}

export type BlockType = 'stone' | 'grass' | 'wood' | 'crystal' | 'player_block';

export interface BlockTile {
  key: string;
  gx: number;
  gy: number;
  type: BlockType;
  hp: number;
  maxHp: number;
  ownerId?: string;
  color?: string;
}

export interface RuneShrine {
  id: string;
  x: number;
  y: number;
  cooldown: number;
  spinsUsed: number;
  maxSpins: number;
}

export interface ResourceDrop {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'block' | 'shard' | 'heart';
  amount: number;
  ttl: number;
  voidBounced?: boolean;
}

export interface BombEntity {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
  radius: number;
  damage: number;
  knockbackMult: number;
  color: string;
  voidBounced?: boolean;
}

export interface ProjectileEntity {
  id: string;
  ownerId: string;
  kind: 'shard';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  ttl: number;
  color: string;
}

export type GameEventType =
  | 'punch'
  | 'block_place'
  | 'block_break'
  | 'bomb_explode'
  | 'shard_throw'
  | 'void_bounce'
  | 'heal'
  | 'rune_spin'
  | 'jump'
  | 'dash'
  | 'ko'
  | 'revive'
  | 'pickup'
  | 'void_rise';

export interface GameEvent {
  seq: number;
  type: GameEventType;
  x: number;
  y: number;
  playerId?: string;
  text?: string;
  color?: string;
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  punchPressed: boolean;
  buildPressed: boolean;
  bombPressed: boolean;
  bombHeld: boolean;
  abilityPressed: boolean;
  spinPressed: boolean;
  aimX: number;
  aimY: number;
  hasAim: boolean;
}

export interface ActiveRuneSpin {
  runeId: RuneId;
  timer: number;
  seq?: number;
}

export interface PlayerState {
  id: string;
  name: string;
  character: CharacterId;
  isBot: boolean;
  color: string;
  accentColor: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  phoenixUsed: boolean;
  onGround: boolean;
  coyoteTimer: number;
  jumpsLeft: number;
  maxJumps: number;
  blocks: number;
  shards: number;
  runes: RuneId[];
  punchCd: number;
  punchAnim: number;
  punchAimX: number;
  punchAimY: number;
  bombCd: number;
  bombCharging: boolean;
  bombCharge: number;
  abilityCd: number;
  invulnTimer: number;
  invisTimer: number;
  knightBuffTimer: number;
  combatTimer: number;
  shardRegenTimer: number;
  voidTouches: number;
  voidBounceCd: number;
  hitFlash: number;
  regenTimer: number;
  blockRegenTimer: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  lastHitBy: string | null;
  lastHitTimer: number;
  kills: number;
  deaths: number;
  roundKills: number;
  roundDeaths: number;
  damageDealt: number;
  roundWins: number;
  activeSpin: ActiveRuneSpin | null;
  isDummy?: boolean;
}

export type MatchPhase = 'COUNTDOWN' | 'FIGHTING' | 'ROUND_OVER' | 'MATCH_OVER';

export interface GameState {
  mode: 'pve' | 'pvp' | 'tutorial';
  roomCode?: string;
  round: number;
  targetWins: number;
  phase: MatchPhase;
  phaseTimer: number;
  roundTime: number;
  voidActive: boolean;
  voidY: number;
  ceilingY: number;
  voidStartTime: number;
  pvpGraceSeconds: number;
  highestIslandY: number;
  players: PlayerState[];
  blocks: Record<string, BlockTile>;
  shrines: RuneShrine[];
  drops: ResourceDrop[];
  bombs: BombEntity[];
  projectiles: ProjectileEntity[];
  lastRoundWinnerId: string | null;
  matchWinnerId: string | null;
  eventSeq: number;
  events: GameEvent[];
}
