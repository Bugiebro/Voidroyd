import type {
  BombEntity,
  CharacterId,
  GameEvent,
  GameEventType,
  GameState,
  PlayerInput,
  PlayerState,
} from './types.ts';
import {
  AIR_JUMP_VELOCITY,
  ARENA_HALF_WIDTH,
  BASE_HP,
  BOMB_COOLDOWN,
  BUILD_REACH,
  CHARACTER_STATS,
  COYOTE_TIME,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_BLOCKS_CARRY,
  MAX_FALL_SPEED,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_BASE_DAMAGE,
  PUNCH_BASE_KNOCKBACK,
  PUNCH_COOLDOWN,
  PUNCH_RANGE,
  RUNE_SPIN_COST,
  TARGET_ROUND_WINS,
  TILE_SIZE,
  VOID_BASE_RISE_SPEED,
  VOID_INITIAL_Y,
  VOID_MAX_RISE_SPEED,
  VOID_TRIGGER_SECONDS,
} from './constants.ts';
import {
  blockKey,
  buildInitialArena,
  buildTutorialArena,
  generateHigherIslandsIfNeeded,
} from './mapGen.ts';
import { countRune, rollRuneForPlayer, RUNES } from './runes.ts';

export interface PlayerSeed {
  id: string;
  name: string;
  character: CharacterId;
  isBot: boolean;
}

let uidCounter = 1;
function nextUid(prefix: string): string {
  uidCounter = (uidCounter + 1) % 10000000;
  return `${prefix}_${uidCounter}`;
}

function pushEvent(
  state: GameState,
  type: GameEventType,
  x: number,
  y: number,
  playerId?: string,
  text?: string,
  color?: string
): void {
  state.eventSeq += 1;
  const ev: GameEvent = { seq: state.eventSeq, type, x, y, playerId, text, color };
  state.events.push(ev);
  if (state.events.length > 48) {
    state.events.shift();
  }
}

export function createPlayerState(seed: PlayerSeed, index: number, total: number): PlayerState {
  const stats = CHARACTER_STATS[seed.character];
  const spread = total <= 1 ? 0 : (index - (total - 1) / 2) * 34;

  return {
    id: seed.id,
    name: seed.name,
    character: seed.character,
    isBot: seed.isBot,
    color: stats.color,
    accentColor: stats.accentColor,
    x: spread,
    y: 80,
    vx: 0,
    vy: 0,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    facing: spread <= 0 ? 1 : -1,
    hp: stats.baseHp,
    maxHp: stats.baseHp,
    armor: stats.startArmor,
    alive: true,
    phoenixUsed: false,
    onGround: false,
    coyoteTimer: 0,
    jumpsLeft: stats.baseJumps,
    maxJumps: stats.baseJumps,
    blocks: stats.startBlocks,
    shards: stats.startShards,
    runes: [],
    punchCd: 0,
    punchAnim: 0,
    bombCd: 0,
    abilityCd: 0,
    hitFlash: 0,
    regenTimer: 0,
    blockRegenTimer: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    lastHitBy: null,
    lastHitTimer: 0,
    kills: 0,
    deaths: 0,
    roundKills: 0,
    roundDeaths: 0,
    damageDealt: 0,
    roundWins: 0,
    activeSpin: null,
  };
}

export function createInitialGameState(
  mode: 'pve' | 'pvp',
  seeds: PlayerSeed[],
  roomCode?: string
): GameState {
  const arena = buildInitialArena();
  const players = seeds.map((s, idx) => createPlayerState(s, idx, seeds.length));

  const state: GameState = {
    mode,
    roomCode,
    round: 1,
    targetWins: TARGET_ROUND_WINS,
    phase: 'COUNTDOWN',
    phaseTimer: 1.8,
    roundTime: 0,
    voidActive: false,
    voidY: VOID_INITIAL_Y,
    ceilingY: -420,
    voidStartTime: VOID_TRIGGER_SECONDS,
    highestIslandY: arena.highestIslandY,
    players,
    blocks: arena.blocks,
    shrines: arena.shrines,
    drops: [],
    bombs: [],
    lastRoundWinnerId: null,
    matchWinnerId: null,
    eventSeq: 0,
    events: [],
  };

  return state;
}

export function createTutorialGameState(
  playerId: string,
  playerName: string,
  character: CharacterId
): GameState {
  const arena = buildTutorialArena();
  const trainee = createPlayerState(
    { id: playerId, name: playerName, character, isBot: false },
    0,
    1
  );
  trainee.blocks = 24;
  trainee.shards = 2;

  const dummy = createPlayerState(
    { id: 'tut_dummy', name: 'Target Dummy', character: 'knight', isBot: true },
    0,
    1
  );
  dummy.x = -272;
  dummy.y = 48;
  dummy.facing = 1;
  dummy.isDummy = true;

  return {
    mode: 'tutorial',
    round: 1,
    targetWins: 1,
    phase: 'FIGHTING',
    phaseTimer: 0,
    roundTime: 0,
    voidActive: false,
    voidY: 660,
    ceilingY: -420,
    voidStartTime: 9999,
    highestIslandY: arena.highestIslandY,
    players: [trainee, dummy],
    blocks: arena.blocks,
    shrines: arena.shrines,
    drops: [],
    bombs: [],
    lastRoundWinnerId: null,
    matchWinnerId: null,
    eventSeq: 0,
    events: [],
  };
}

export function switchTutorialCharacter(
  state: GameState,
  playerId: string,
  nextChar: CharacterId
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  const stats = CHARACTER_STATS[nextChar];
  const vitalStacks = countRune(p.runes, 'vital_heart');
  const bootStacks = countRune(p.runes, 'sky_boots');
  const bulwarkStacks = countRune(p.runes, 'iron_bulwark');

  p.character = nextChar;
  p.color = stats.color;
  p.accentColor = stats.accentColor;
  p.maxHp = BASE_HP + vitalStacks * 3;
  p.hp = p.maxHp;
  p.armor = stats.startArmor + bulwarkStacks * 2;
  p.maxJumps = stats.baseJumps + bootStacks;
  p.jumpsLeft = p.maxJumps;
  p.abilityCd = 0;
  p.bombCd = 0;
  p.blocks = Math.max(p.blocks, stats.startBlocks);
  p.shards = Math.max(p.shards, stats.startShards);
  pushEvent(state, 'rune_spin', p.x, p.y - 16, p.id, `${stats.name} Ready`, stats.accentColor);
}

export function startNextRound(state: GameState): void {
  const arena = buildInitialArena();
  state.round += 1;
  state.phase = 'COUNTDOWN';
  state.phaseTimer = 1.8;
  state.roundTime = 0;
  state.voidActive = false;
  state.voidY = VOID_INITIAL_Y;
  state.ceilingY = -420;
  state.highestIslandY = arena.highestIslandY;
  state.blocks = arena.blocks;
  state.shrines = arena.shrines;
  state.drops = [];
  state.bombs = [];
  state.lastRoundWinnerId = null;

  const total = state.players.length;
  state.players.forEach((p, idx) => {
    const stats = CHARACTER_STATS[p.character];
    const spread = total <= 1 ? 0 : (idx - (total - 1) / 2) * 34;
    const vitalStacks = countRune(p.runes, 'vital_heart');
    const bootStacks = countRune(p.runes, 'sky_boots');
    const masonryStacks = countRune(p.runes, 'masonry_kit');
    const bulwarkStacks = countRune(p.runes, 'iron_bulwark');

    p.x = spread;
    p.y = 80;
    p.vx = 0;
    p.vy = 0;
    p.facing = spread <= 0 ? 1 : -1;
    p.maxHp = BASE_HP + vitalStacks * 3;
    p.hp = p.maxHp;
    p.armor = stats.startArmor + bulwarkStacks * 2;
    p.alive = true;
    p.phoenixUsed = false;
    p.onGround = false;
    p.coyoteTimer = 0;
    p.maxJumps = stats.baseJumps + bootStacks;
    p.jumpsLeft = p.maxJumps;
    p.blocks = Math.min(MAX_BLOCKS_CARRY, stats.startBlocks + masonryStacks * 6);
    p.shards = Math.max(p.shards, stats.startShards);
    p.punchCd = 0;
    p.punchAnim = 0;
    p.bombCd = 0;
    p.abilityCd = 0;
    p.hitFlash = 0;
    p.regenTimer = 0;
    p.blockRegenTimer = 0;
    p.dashTimer = 0;
    p.lastHitBy = null;
    p.lastHitTimer = 0;
    p.roundKills = 0;
    p.roundDeaths = 0;
    p.activeSpin = null;
  });
}

function getMoveSpeed(p: PlayerState): number {
  const base = CHARACTER_STATS[p.character].moveSpeed;
  const bootStacks = countRune(p.runes, 'sky_boots');
  return base * (1 + bootStacks * 0.14);
}

function getKnockbackResist(p: PlayerState): number {
  const base = CHARACTER_STATS[p.character].knockbackResist;
  const bulwark = countRune(p.runes, 'iron_bulwark') * 0.2;
  return Math.min(0.75, base + bulwark);
}

function resolveBlockCollisionX(state: GameState, p: PlayerState): void {
  const halfW = p.width / 2;
  const halfH = p.height / 2;
  const leftTile = Math.floor((p.x - halfW) / TILE_SIZE);
  const rightTile = Math.floor((p.x + halfW - 0.01) / TILE_SIZE);
  const topTile = Math.floor((p.y - halfH + 3) / TILE_SIZE);
  const bottomTile = Math.floor((p.y + halfH - 3) / TILE_SIZE);

  for (let gy = topTile; gy <= bottomTile; gy++) {
    for (let gx = leftTile; gx <= rightTile; gx++) {
      if (state.blocks[blockKey(gx, gy)]) {
        const tileLeft = gx * TILE_SIZE;
        const tileRight = tileLeft + TILE_SIZE;
        if (p.vx > 0) {
          p.x = tileLeft - halfW;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = tileRight + halfW;
          p.vx = 0;
        }
      }
    }
  }
}

function resolveBlockCollisionY(state: GameState, p: PlayerState): void {
  const halfW = p.width / 2 - 2;
  const halfH = p.height / 2;
  const leftTile = Math.floor((p.x - halfW) / TILE_SIZE);
  const rightTile = Math.floor((p.x + halfW) / TILE_SIZE);
  const topTile = Math.floor((p.y - halfH) / TILE_SIZE);
  const bottomTile = Math.floor((p.y + halfH) / TILE_SIZE);

  p.onGround = false;

  for (let gy = topTile; gy <= bottomTile; gy++) {
    for (let gx = leftTile; gx <= rightTile; gx++) {
      if (state.blocks[blockKey(gx, gy)]) {
        const tileTop = gy * TILE_SIZE;
        const tileBottom = tileTop + TILE_SIZE;
        if (p.vy > 0) {
          p.y = tileTop - halfH;
          p.vy = 0;
          p.onGround = true;
          p.jumpsLeft = p.maxJumps;
          p.coyoteTimer = COYOTE_TIME;
        } else if (p.vy < 0) {
          p.y = tileBottom + halfH;
          p.vy = 0;
        }
      }
    }
  }
}

function damageBlock(state: GameState, key: string, dmg: number): void {
  const tile = state.blocks[key];
  if (!tile) return;
  tile.hp -= dmg;
  if (tile.hp <= 0) {
    delete state.blocks[key];
    const wx = tile.gx * TILE_SIZE + TILE_SIZE / 2;
    const wy = tile.gy * TILE_SIZE + TILE_SIZE / 2;
    pushEvent(
      state,
      'block_break',
      wx,
      wy,
      undefined,
      undefined,
      tile.type === 'crystal' ? '#22D3EE' : '#94A3B8'
    );

    if (tile.type === 'crystal') {
      state.drops.push({
        id: nextUid('drop'),
        x: wx - 8,
        y: wy - 6,
        vx: -45,
        vy: -170,
        kind: 'shard',
        amount: 2,
        ttl: 24,
      });
      state.drops.push({
        id: nextUid('drop'),
        x: wx + 8,
        y: wy - 6,
        vx: 45,
        vy: -190,
        kind: 'block',
        amount: 3,
        ttl: 24,
      });
    } else if (tile.type === 'grass' || tile.type === 'stone') {
      if (Math.random() < 0.35) {
        state.drops.push({
          id: nextUid('drop'),
          x: wx,
          y: wy - 6,
          vx: (Math.random() - 0.5) * 60,
          vy: -150,
          kind: 'block',
          amount: 1,
          ttl: 20,
        });
      }
    }
  }
}

function applyDamageToPlayer(
  state: GameState,
  target: PlayerState,
  attacker: PlayerState | null,
  rawDamage: number,
  kbX: number,
  kbY: number
): void {
  if (!target.alive) return;

  let remainingDmg = rawDamage;
  if (target.armor > 0) {
    const absorbed = Math.min(target.armor, remainingDmg);
    target.armor -= absorbed;
    remainingDmg -= absorbed;
  }

  target.hp = Math.max(0, target.hp - remainingDmg);
  target.hitFlash = 0.22;

  const resist = 1 - getKnockbackResist(target);
  target.vx = kbX * resist;
  target.vy = Math.min(target.vy, 0) + kbY * resist;
  target.onGround = false;

  if (attacker && attacker.id !== target.id) {
    target.lastHitBy = attacker.id;
    target.lastHitTimer = 7.0;
    attacker.damageDealt += Math.max(rawDamage, 1);
  }
}

function computeAimUnit(player: PlayerState, input: PlayerInput): { ax: number; ay: number } {
  if (input.hasAim) {
    const dx = input.aimX - player.x;
    const dy = input.aimY - player.y;
    const len = Math.hypot(dx, dy);
    if (len > 4) {
      return { ax: dx / len, ay: dy / len };
    }
  }
  if (input.up) {
    return { ax: player.facing * 0.7, ay: -0.7 };
  }
  return { ax: player.facing, ay: -0.15 };
}

export function getBuildPreviewTile(
  state: GameState,
  player: PlayerState,
  input: PlayerInput
): { gx: number; gy: number; valid: boolean } {
  let tx = player.x + player.facing * TILE_SIZE;
  let ty = player.y + 24;

  if (input.hasAim) {
    const dx = input.aimX - player.x;
    const dy = input.aimY - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > BUILD_REACH) {
      const scale = BUILD_REACH / dist;
      tx = player.x + dx * scale;
      ty = player.y + dy * scale;
    } else {
      tx = input.aimX;
      ty = input.aimY;
    }
  }

  const gx = Math.floor(tx / TILE_SIZE);
  const gy = Math.floor(ty / TILE_SIZE);
  const key = blockKey(gx, gy);

  if (Math.abs(gx * TILE_SIZE) > ARENA_HALF_WIDTH) {
    return { gx, gy, valid: false };
  }
  if (gy * TILE_SIZE < state.ceilingY + TILE_SIZE) {
    return { gx, gy, valid: false };
  }
  if (state.blocks[key]) {
    return { gx, gy, valid: false };
  }

  const tileLeft = gx * TILE_SIZE;
  const tileRight = tileLeft + TILE_SIZE;
  const tileTop = gy * TILE_SIZE;
  const tileBottom = tileTop + TILE_SIZE;

  for (const other of state.players) {
    if (!other.alive) continue;
    const pLeft = other.x - other.width / 2 + 4;
    const pRight = other.x + other.width / 2 - 4;
    const pTop = other.y - other.height / 2 + 4;
    const pBottom = other.y + other.height / 2 - 4;
    if (tileRight > pLeft && tileLeft < pRight && tileBottom > pTop && tileTop < pBottom) {
      return { gx, gy, valid: false };
    }
  }

  return { gx, gy, valid: true };
}

function detonateBomb(state: GameState, bomb: BombEntity): void {
  const owner = state.players.find((p) => p.id === bomb.ownerId) ?? null;
  pushEvent(state, 'bomb_explode', bomb.x, bomb.y, bomb.ownerId, undefined, bomb.color);

  // Damage blocks in radius
  const minGx = Math.floor((bomb.x - bomb.radius) / TILE_SIZE);
  const maxGx = Math.floor((bomb.x + bomb.radius) / TILE_SIZE);
  const minGy = Math.floor((bomb.y - bomb.radius) / TILE_SIZE);
  const maxGy = Math.floor((bomb.y + bomb.radius) / TILE_SIZE);

  for (let gy = minGy; gy <= maxGy; gy++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const cx = gx * TILE_SIZE + TILE_SIZE / 2;
      const cy = gy * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(cx - bomb.x, cy - bomb.y) <= bomb.radius) {
        damageBlock(state, blockKey(gx, gy), 3);
      }
    }
  }

  // Damage and launch players
  for (const p of state.players) {
    if (!p.alive) continue;
    const dx = p.x - bomb.x;
    const dy = p.y - bomb.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= bomb.radius + 16) {
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      const falloff = Math.max(0.55, 1 - dist / (bomb.radius + 24));
      applyDamageToPlayer(
        state,
        p,
        owner,
        bomb.damage,
        nx * 540 * falloff,
        (ny * 420 - 240) * falloff
      );
    }
  }
}

function eliminateOrRevive(state: GameState, player: PlayerState, voidKO: boolean): void {
  if (!player.alive) return;

  if (countRune(player.runes, 'phoenix_feather') > 0 && !player.phoenixUsed) {
    player.phoenixUsed = true;
    player.hp = Math.min(player.maxHp, 5);
    if (voidKO || player.y > state.voidY - 80) {
      player.y = state.voidY - 120;
    }
    if (Math.abs(player.x) > ARENA_HALF_WIDTH - 40) {
      player.x = Math.sign(player.x) * (ARENA_HALF_WIDTH - 120);
    }
    player.vy = -720;
    player.vx = -Math.sign(player.x || 1) * 140;
    player.jumpsLeft = player.maxJumps;
    pushEvent(state, 'revive', player.x, player.y, player.id, 'PHOENIX REVIVE!', '#FBBF24');
    return;
  }

  player.alive = false;
  player.hp = 0;
  player.deaths += 1;
  player.roundDeaths += 1;

  if (player.lastHitBy && player.lastHitTimer > 0) {
    const killer = state.players.find((p) => p.id === player.lastHitBy);
    if (killer && killer.id !== player.id) {
      killer.kills += 1;
      killer.roundKills += 1;
      const vamp = countRune(killer.runes, 'vampiric_edge');
      if (vamp > 0 && killer.alive) {
        killer.hp = Math.min(killer.maxHp, killer.hp + vamp * 3);
        pushEvent(state, 'heal', killer.x, killer.y, killer.id, `+${vamp * 3} HP`, '#FB7185');
      }
    }
  }

  pushEvent(state, 'ko', player.x, player.y, player.id, `${player.name} KO!`, '#EF4444');
}

export function stepGameState(
  state: GameState,
  inputs: Record<string, PlayerInput>,
  dt: number
): void {
  const clampedDt = Math.min(dt, 0.05);

  if (state.phase === 'COUNTDOWN') {
    state.phaseTimer -= clampedDt;
    if (state.phaseTimer <= 0) {
      state.phase = 'FIGHTING';
      state.phaseTimer = 0;
    }
    return;
  }

  if (state.phase === 'ROUND_OVER') {
    state.phaseTimer -= clampedDt;
    if (state.phaseTimer <= 0) {
      startNextRound(state);
    }
    return;
  }

  if (state.phase === 'MATCH_OVER') {
    return;
  }

  // FIGHTING phase
  state.roundTime += clampedDt;

  // Rising Void after 15 seconds (disabled in tutorial so players can practice safely)
  if (state.mode !== 'tutorial') {
    if (!state.voidActive && state.roundTime >= state.voidStartTime) {
      state.voidActive = true;
      pushEvent(state, 'void_rise', 0, state.voidY, undefined, 'THE VOID IS RISING!', '#8B5CF6');
    }

    if (state.voidActive) {
      const elapsedVoid = state.roundTime - state.voidStartTime;
      const speed = Math.min(
        VOID_MAX_RISE_SPEED,
        VOID_BASE_RISE_SPEED + elapsedVoid * 0.45
      );
      state.voidY -= speed * clampedDt;
    }

    // Shared camera ceiling tracks the lowest active fighter and rising void so nobody climbs infinitely away
    let lowestAliveY = state.voidY - 140;
    let hasAlive = false;
    for (const pl of state.players) {
      if (pl.alive) {
        if (!hasAlive || pl.y > lowestAliveY) {
          lowestAliveY = pl.y;
          hasAlive = true;
        }
      }
    }
    const desiredCeiling = Math.min(-420, Math.max(lowestAliveY - 460, state.voidY - 720));
    state.ceilingY += (desiredCeiling - state.ceilingY) * Math.min(1, clampedDt * 4.5);
  }

  // Keep generating higher islands inside/just above the climbable band
  generateHigherIslandsIfNeeded(state, state.ceilingY - 240);

  // Update Shrine cooldowns
  for (const shrine of state.shrines) {
    if (shrine.cooldown > 0) {
      shrine.cooldown = Math.max(0, shrine.cooldown - clampedDt);
    }
  }

  // Update each player
  for (const p of state.players) {
    if (p.activeSpin) {
      p.activeSpin.timer -= clampedDt;
      if (p.activeSpin.timer <= 0) p.activeSpin = null;
    }
    if (!p.alive) continue;

    const input = inputs[p.id];
    if (p.punchCd > 0) p.punchCd = Math.max(0, p.punchCd - clampedDt);
    if (p.punchAnim > 0) p.punchAnim = Math.max(0, p.punchAnim - clampedDt);
    if (p.bombCd > 0) p.bombCd = Math.max(0, p.bombCd - clampedDt);
    if (p.abilityCd > 0) p.abilityCd = Math.max(0, p.abilityCd - clampedDt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - clampedDt);
    if (p.lastHitTimer > 0) p.lastHitTimer = Math.max(0, p.lastHitTimer - clampedDt);
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - clampedDt);

    // Passive Regen Aura rune
    const regenStacks = countRune(p.runes, 'regen_aura');
    if (regenStacks > 0 && p.hp < p.maxHp) {
      p.regenTimer += clampedDt;
      const interval = 6 / regenStacks;
      if (p.regenTimer >= interval) {
        p.regenTimer = 0;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        pushEvent(state, 'heal', p.x, p.y - 16, p.id, '+1 HP', '#34D399');
      }
    }

    // Slow passive building block trickle so players don't permanently softlock
    if (p.blocks < 6) {
      p.blockRegenTimer += clampedDt;
      if (p.blockRegenTimer >= 4.2) {
        p.blockRegenTimer = 0;
        p.blocks += 1;
      }
    } else {
      p.blockRegenTimer = 0;
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - clampedDt);
      p.vx = p.dashVx;
      p.vy = p.dashVy;

      // Knight Aegis Bash hits enemies & weak blocks during dash
      if (p.character === 'knight') {
        for (const other of state.players) {
          if (other.id === p.id || !other.alive || other.hitFlash > 0.05) continue;
          if (Math.hypot(other.x - p.x, other.y - p.y) < 38) {
            applyDamageToPlayer(
              state,
              other,
              p,
              1,
              Math.sign(p.dashVx || p.facing) * 480,
              -220
            );
          }
        }
        const frontGx = Math.floor((p.x + Math.sign(p.dashVx || p.facing) * 20) / TILE_SIZE);
        const frontGy = Math.floor(p.y / TILE_SIZE);
        damageBlock(state, blockKey(frontGx, frontGy), 2);
      }
    } else if (input) {
      const speed = getMoveSpeed(p);
      const accel = p.onGround ? 2600 : 1750;
      let targetVx = 0;
      if (input.left) {
        targetVx -= speed;
        p.facing = -1;
      }
      if (input.right) {
        targetVx += speed;
        p.facing = 1;
      }
      if (input.hasAim) {
        const aimDx = input.aimX - p.x;
        if (Math.abs(aimDx) > 10 && !input.left && !input.right) {
          p.facing = aimDx >= 0 ? 1 : -1;
        }
      }

      if (p.vx < targetVx) {
        p.vx = Math.min(targetVx, p.vx + accel * clampedDt);
      } else if (p.vx > targetVx) {
        p.vx = Math.max(targetVx, p.vx - accel * clampedDt);
      }

      // Jump with coyote time & extra jumps
      if (input.jumpPressed) {
        if (p.onGround || p.coyoteTimer > 0) {
          p.vy = JUMP_VELOCITY;
          p.onGround = false;
          p.coyoteTimer = 0;
          p.jumpsLeft = Math.max(0, p.maxJumps - 1);
          pushEvent(state, 'jump', p.x, p.y + p.height / 2, p.id);
        } else if (p.jumpsLeft > 0) {
          p.vy = AIR_JUMP_VELOCITY;
          p.jumpsLeft -= 1;
          pushEvent(state, 'jump', p.x, p.y + p.height / 2, p.id, undefined, '#E2E8F0');
        }
      }

      // Fast fall
      if (input.down && !p.onGround && p.vy < 460) {
        p.vy += GRAVITY * 0.9 * clampedDt;
      }
    }

    // Gravity & Movement integration
    if (p.dashTimer <= 0) {
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * clampedDt);
    }

    p.x += p.vx * clampedDt;
    resolveBlockCollisionX(state, p);

    p.y += p.vy * clampedDt;
    resolveBlockCollisionY(state, p);

    // Enforce shared playable ceiling
    if (p.y - p.height / 2 < state.ceilingY) {
      p.y = state.ceilingY + p.height / 2;
      if (p.vy < 0) p.vy = 0;
    }

    // Actions
    if (input) {
      // Standard Punch (1 base dmg + knockback + block dmg)
      if (input.punchPressed && p.punchCd <= 0) {
        p.punchCd = PUNCH_COOLDOWN;
        p.punchAnim = 0.2;
        const { ax, ay } = computeAimUnit(p, input);
        if (Math.abs(ax) > 0.15) p.facing = ax >= 0 ? 1 : -1;

        const hasTempest = countRune(p.runes, 'tempest_fist') > 0;
        const titanStacks = countRune(p.runes, 'titan_knuckles');
        const punchDmg = PUNCH_BASE_DAMAGE + titanStacks;
        const kbMult = 1 + titanStacks * 0.3 + (hasTempest ? 0.4 : 0);
        const reach = hasTempest ? PUNCH_RANGE + 26 : PUNCH_RANGE;

        const hitCenterX = p.x + ax * 28;
        const hitCenterY = p.y + ay * 24;
        pushEvent(
          state,
          'punch',
          hitCenterX,
          hitCenterY,
          p.id,
          undefined,
          hasTempest ? '#06B6D4' : p.accentColor
        );

        // Hit opponents
        for (const other of state.players) {
          if (other.id === p.id || !other.alive) continue;
          const dist = Math.hypot(other.x - hitCenterX, other.y - hitCenterY);
          if (dist <= reach) {
            const dirX = Math.abs(ax) > 0.2 ? Math.sign(ax) : Math.sign(other.x - p.x || p.facing);
            const kb = PUNCH_BASE_KNOCKBACK * kbMult;
            applyDamageToPlayer(
              state,
              other,
              p,
              punchDmg,
              dirX * kb,
              Math.min(-180, ay * kb - 160)
            );
          }
        }

        // Hit destructible blocks
        const blkGx = Math.floor((p.x + ax * 30) / TILE_SIZE);
        const blkGy = Math.floor((p.y + ay * 26) / TILE_SIZE);
        const targetKey = blockKey(blkGx, blkGy);
        if (state.blocks[targetKey]) {
          damageBlock(state, targetKey, punchDmg);
        } else {
          // Also check chest-level block in facing direction
          const frontKey = blockKey(
            Math.floor((p.x + p.facing * 26) / TILE_SIZE),
            Math.floor(p.y / TILE_SIZE)
          );
          if (state.blocks[frontKey]) {
            damageBlock(state, frontKey, punchDmg);
          }
        }
      }

      // Build Block (Bommy-style building)
      if (input.buildPressed && p.blocks > 0) {
        const preview = getBuildPreviewTile(state, p, input);
        if (preview.valid) {
          const k = blockKey(preview.gx, preview.gy);
          state.blocks[k] = {
            key: k,
            gx: preview.gx,
            gy: preview.gy,
            type: 'player_block',
            hp: 2,
            maxHp: 2,
            ownerId: p.id,
            color: p.accentColor,
          };
          p.blocks -= 1;
          pushEvent(
            state,
            'block_place',
            preview.gx * TILE_SIZE + TILE_SIZE / 2,
            preview.gy * TILE_SIZE + TILE_SIZE / 2,
            p.id,
            undefined,
            p.accentColor
          );
        }
      }

      // Throw Bomb
      if (input.bombPressed && p.bombCd <= 0) {
        const fuseStacks = countRune(p.runes, 'demolition_fuse');
        p.bombCd = BOMB_COOLDOWN * (fuseStacks > 0 ? Math.pow(0.7, fuseStacks) : 1);
        const { ax, ay } = computeAimUnit(p, input);
        state.bombs.push({
          id: nextUid('bomb'),
          ownerId: p.id,
          x: p.x + ax * 16,
          y: p.y - 6,
          vx: ax * 460 + p.vx * 0.25,
          vy: Math.min(-180, ay * 420 - 150),
          fuse: 1.35,
          radius: 90 + fuseStacks * 26,
          damage: 2 + fuseStacks,
          color: p.accentColor,
        });
      }

      // Class Ability
      if (input.abilityPressed && p.abilityCd <= 0) {
        if (p.character === 'cleric') {
          p.abilityCd = 10;
          const healAmt = 3;
          p.hp = Math.min(p.maxHp, p.hp + healAmt);
          pushEvent(state, 'heal', p.x, p.y, p.id, `+${healAmt} HP`, '#F59E0B');
          for (const other of state.players) {
            if (other.id === p.id || !other.alive) continue;
            const d = Math.hypot(other.x - p.x, other.y - p.y);
            if (d < 92) {
              const nx = d > 1 ? (other.x - p.x) / d : p.facing;
              applyDamageToPlayer(state, other, p, 0, nx * 380, -200);
            }
          }
        } else if (p.character === 'knight') {
          p.abilityCd = 6.5;
          const { ax } = computeAimUnit(p, input);
          const dir = Math.abs(ax) > 0.15 ? Math.sign(ax) : p.facing;
          p.facing = dir >= 0 ? 1 : -1;
          p.dashTimer = 0.22;
          p.dashVx = p.facing * 560;
          p.dashVy = -40;
          pushEvent(state, 'dash', p.x, p.y, p.id, 'AEGIS BASH', '#93C5FD');
        } else if (p.character === 'merchant') {
          p.abilityCd = 5.5;
          if (p.blocks >= 2) {
            p.blocks -= 2;
            p.shards += 1;
            pushEvent(state, 'pickup', p.x, p.y - 16, p.id, '+1 SHARD', '#FBBF24');
          } else {
            pushEvent(state, 'punch', p.x, p.y, p.id, 'COIN BURST', '#FBBF24');
            for (const other of state.players) {
              if (other.id === p.id || !other.alive) continue;
              const d = Math.hypot(other.x - p.x, other.y - p.y);
              if (d < 95) {
                const nx = d > 1 ? (other.x - p.x) / d : p.facing;
                applyDamageToPlayer(state, other, p, 1, nx * 390, -210);
              }
            }
          }
        } else if (p.character === 'scout') {
          p.abilityCd = 4.2;
          const { ax, ay } = computeAimUnit(p, input);
          p.dashTimer = 0.18;
          p.dashVx = ax * 640;
          p.dashVy = ay * 540 - 60;
          pushEvent(state, 'dash', p.x, p.y, p.id, 'GALE DASH', '#FCA5A5');
        }
      }

      // Spin Rune Shrine
      if (input.spinPressed && p.shards >= RUNE_SPIN_COST) {
        for (const shrine of state.shrines) {
          if (shrine.cooldown > 0 || shrine.spinsUsed >= shrine.maxSpins) continue;
          const dist = Math.hypot(shrine.x - p.x, shrine.y - 16 - p.y);
          if (dist <= 64) {
            p.shards -= RUNE_SPIN_COST;
            shrine.cooldown = 3.5;
            shrine.spinsUsed += 1;
            const rolled = rollRuneForPlayer(p.character, p.runes);
            p.runes.push(rolled.id);
            p.activeSpin = { runeId: rolled.id, timer: 3.3, seq: state.eventSeq + 1 };

            // Immediate effects
            if (rolled.id === 'vital_heart') {
              p.maxHp += 3;
              p.hp = Math.min(p.maxHp, p.hp + 3);
            } else if (rolled.id === 'sky_boots') {
              p.maxJumps += 1;
              p.jumpsLeft += 1;
            } else if (rolled.id === 'masonry_kit') {
              p.blocks = Math.min(MAX_BLOCKS_CARRY, p.blocks + 14);
            } else if (rolled.id === 'iron_bulwark') {
              p.armor += 2;
            }

            pushEvent(
              state,
              'rune_spin',
              shrine.x,
              shrine.y - 24,
              p.id,
              `${RUNES[rolled.id].name}`,
              rolled.color
            );
            break;
          }
        }
      }
    }

    // Check lethal damage, horizontal out-of-bounds, or rising void
    const outOfBounds = Math.abs(p.x) > ARENA_HALF_WIDTH + 140;
    const hitVoid = p.y + p.height / 2 > state.voidY + 8;
    if (p.hp <= 0 || outOfBounds || hitVoid) {
      eliminateOrRevive(state, p, hitVoid || outOfBounds);
    }
  }

  // Update Bombs
  for (let i = state.bombs.length - 1; i >= 0; i--) {
    const b = state.bombs[i];
    b.fuse -= clampedDt;
    b.vy = Math.min(MAX_FALL_SPEED, b.vy + GRAVITY * 0.72 * clampedDt);
    b.x += b.vx * clampedDt;
    b.y += b.vy * clampedDt;

    const gx = Math.floor(b.x / TILE_SIZE);
    const gy = Math.floor(b.y / TILE_SIZE);
    let explode = b.fuse <= 0 || b.y > state.voidY;

    if (state.blocks[blockKey(gx, gy)]) {
      // Bounce slightly or detonate on impact if moving fast
      if (Math.hypot(b.vx, b.vy) > 220) {
        b.vy = -Math.abs(b.vy) * 0.45;
        b.vx *= 0.65;
        b.y = gy * TILE_SIZE - 4;
      } else {
        b.vx *= 0.75;
        b.vy = 0;
      }
    }

    for (const p of state.players) {
      if (!p.alive) continue;
      if (p.id === b.ownerId && b.fuse > 1.05) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) < 22) {
        explode = true;
        break;
      }
    }

    if (explode) {
      detonateBomb(state, b);
      state.bombs.splice(i, 1);
    }
  }

  // Update Drops & Pickups
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i];
    d.ttl -= clampedDt;
    d.vy = Math.min(500, d.vy + GRAVITY * 0.6 * clampedDt);
    d.x += d.vx * clampedDt;
    d.y += d.vy * clampedDt;
    d.vx *= 0.94;

    const gx = Math.floor(d.x / TILE_SIZE);
    const gy = Math.floor((d.y + 8) / TILE_SIZE);
    if (state.blocks[blockKey(gx, gy)]) {
      d.y = gy * TILE_SIZE - 8;
      d.vy = 0;
    }

    let collected = false;
    for (const p of state.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - d.x, p.y - d.y) < 28) {
        if (d.kind === 'block') {
          p.blocks = Math.min(MAX_BLOCKS_CARRY, p.blocks + d.amount);
          pushEvent(state, 'pickup', p.x, p.y - 12, p.id, `+${d.amount} Blocks`, '#CBD5E1');
        } else if (d.kind === 'shard') {
          p.shards += d.amount;
          pushEvent(state, 'pickup', p.x, p.y - 12, p.id, `+${d.amount} Shards`, '#22D3EE');
        } else if (d.kind === 'heart') {
          p.hp = Math.min(p.maxHp, p.hp + d.amount);
          pushEvent(state, 'heal', p.x, p.y - 12, p.id, `+${d.amount} HP`, '#FB7185');
        }
        collected = true;
        break;
      }
    }

    if (collected || d.ttl <= 0 || d.y > state.voidY) {
      state.drops.splice(i, 1);
    }
  }

  // Tutorial infinite practice replenishment & dummy respawning
  if (state.mode === 'tutorial') {
    for (const p of state.players) {
      if (p.isDummy) {
        if (!p.alive || p.y > 460 || p.hp <= 0) {
          p.alive = true;
          p.hp = p.maxHp;
          p.armor = CHARACTER_STATS[p.character].startArmor;
          p.x = -272;
          p.y = 48;
          p.vx = 0;
          p.vy = 0;
        }
      } else {
        if (!p.alive || p.y > 460 || p.hp <= 0) {
          p.alive = true;
          p.hp = p.maxHp;
          p.x = 0;
          p.y = 70;
          p.vx = 0;
          p.vy = 0;
          p.jumpsLeft = p.maxJumps;
          pushEvent(state, 'revive', p.x, p.y, p.id, 'Reset to Center', '#38BDF8');
        }
        if (p.blocks < 10) {
          p.blocks = 20;
        }
      }
    }
    return;
  }

  // Check Round End
  const alivePlayers = state.players.filter((p) => p.alive);
  if (state.players.length >= 2 && alivePlayers.length <= 1) {
    const winner = alivePlayers[0] ?? null;
    if (winner) {
      winner.roundWins += 1;
      state.lastRoundWinnerId = winner.id;
      if (winner.roundWins >= state.targetWins) {
        state.phase = 'MATCH_OVER';
        state.matchWinnerId = winner.id;
        state.phaseTimer = 0;
      } else {
        state.phase = 'ROUND_OVER';
        state.phaseTimer = 4.6;
      }
    } else {
      state.lastRoundWinnerId = null;
      state.phase = 'ROUND_OVER';
      state.phaseTimer = 4.2;
    }
  }
}
