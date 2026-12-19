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
  BOMB_CHARGE_DURATION,
  BOMB_COOLDOWN,
  BOMB_GRAVITY_FACTOR,
  BUILD_REACH,
  CHARACTER_STATS,
  COYOTE_TIME,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_BLOCKS_CARRY,
  MAX_FALL_SPEED,
  PLAYER_BLOCK_HP,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_BASE_DAMAGE,
  PUNCH_BASE_KNOCKBACK,
  PUNCH_COOLDOWN,
  PUNCH_RANGE,
  PVP_GRACE_SECONDS,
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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

export function isPvpProtected(state: GameState): boolean {
  return state.mode !== 'tutorial' && state.roundTime < state.pvpGraceSeconds;
}

export function createPlayerState(seed: PlayerSeed, index: number, total: number): PlayerState {
  const stats = CHARACTER_STATS[seed.character];
  const spread = total <= 1 ? 0 : (index - (total - 1) / 2) * 34;
  const facing: 1 | -1 = spread <= 0 ? 1 : -1;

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
    facing,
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
    punchAimX: facing,
    punchAimY: 0,
    bombCd: 0,
    bombCharging: false,
    bombCharge: 0,
    abilityCd: 0,
    invulnTimer: 0,
    invisTimer: 0,
    knightBuffTimer: 0,
    combatTimer: 0,
    shardRegenTimer: 0,
    voidTouches: 0,
    voidBounceCd: 0,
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

  return {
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
    pvpGraceSeconds: PVP_GRACE_SECONDS,
    highestIslandY: arena.highestIslandY,
    players,
    blocks: arena.blocks,
    shrines: arena.shrines,
    drops: [],
    bombs: [],
    projectiles: [],
    lastRoundWinnerId: null,
    matchWinnerId: null,
    eventSeq: 0,
    events: [],
  };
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
  trainee.shards = Math.max(3, trainee.shards);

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
    pvpGraceSeconds: 0,
    highestIslandY: arena.highestIslandY,
    players: [trainee, dummy],
    blocks: arena.blocks,
    shrines: arena.shrines,
    drops: [],
    bombs: [],
    projectiles: [],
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
  p.bombCharging = false;
  p.bombCharge = 0;
  p.invulnTimer = 0;
  p.invisTimer = 0;
  p.knightBuffTimer = 0;
  p.combatTimer = 0;
  p.shardRegenTimer = 0;
  p.voidTouches = 0;
  p.voidBounceCd = 0;
  p.blocks = Math.max(p.blocks, stats.startBlocks);
  p.shards = Math.max(p.shards, Math.max(2, stats.startShards));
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
  state.projectiles = [];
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
    p.punchAimX = p.facing;
    p.punchAimY = 0;
    p.bombCd = 0;
    p.bombCharging = false;
    p.bombCharge = 0;
    p.abilityCd = 0;
    p.invulnTimer = 0;
    p.invisTimer = 0;
    p.knightBuffTimer = 0;
    p.combatTimer = 0;
    p.shardRegenTimer = 0;
    p.voidTouches = 0;
    p.voidBounceCd = 0;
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
  return base * (1 + bootStacks * 0.14) * (p.isBot ? 0.91 : 1);
}

function getKnockbackResist(p: PlayerState): number {
  const base = CHARACTER_STATS[p.character].knockbackResist;
  const bulwark = countRune(p.runes, 'iron_bulwark') * 0.2;
  return Math.min(0.75, base + bulwark);
}

function getDamageResist(p: PlayerState): number {
  return CHARACTER_STATS[p.character].damageResist;
}

function resolveBlockCollisionX(state: GameState, p: PlayerState, dx: number): void {
  if (dx === 0) return;
  const halfW = p.width / 2;
  const halfH = p.height / 2;
  const leftTile = Math.floor((p.x - halfW + 0.01) / TILE_SIZE);
  const rightTile = Math.floor((p.x + halfW - 0.01) / TILE_SIZE);
  const topTile = Math.floor((p.y - halfH + 2) / TILE_SIZE);
  const bottomTile = Math.floor((p.y + halfH - 2) / TILE_SIZE);

  let bestSnapX: number | null = null;
  for (let gy = topTile; gy <= bottomTile; gy++) {
    for (let gx = leftTile; gx <= rightTile; gx++) {
      if (!state.blocks[blockKey(gx, gy)]) continue;
      const tileLeft = gx * TILE_SIZE;
      const tileRight = tileLeft + TILE_SIZE;
      if (dx > 0) {
        const snap = tileLeft - halfW;
        if (bestSnapX === null || snap < bestSnapX) bestSnapX = snap;
      } else {
        const snap = tileRight + halfW;
        if (bestSnapX === null || snap > bestSnapX) bestSnapX = snap;
      }
    }
  }

  if (bestSnapX !== null) {
    p.x = bestSnapX;
    p.vx = 0;
  }
}

function resolveBlockCollisionY(state: GameState, p: PlayerState, dy: number): boolean {
  if (dy === 0) return false;
  const halfW = p.width / 2 - 2;
  const halfH = p.height / 2;
  const leftTile = Math.floor((p.x - halfW + 0.01) / TILE_SIZE);
  const rightTile = Math.floor((p.x + halfW - 0.01) / TILE_SIZE);
  const topTile = Math.floor((p.y - halfH + 0.01) / TILE_SIZE);
  const bottomTile = Math.floor((p.y + halfH - 0.01) / TILE_SIZE);

  let bestSnapY: number | null = null;

  for (let gy = topTile; gy <= bottomTile; gy++) {
    for (let gx = leftTile; gx <= rightTile; gx++) {
      if (!state.blocks[blockKey(gx, gy)]) continue;
      const tileTop = gy * TILE_SIZE;
      const tileBottom = tileTop + TILE_SIZE;
      if (dy > 0) {
        const snap = tileTop - halfH;
        if (bestSnapY === null || snap < bestSnapY) bestSnapY = snap;
      } else {
        const snap = tileBottom + halfH;
        if (bestSnapY === null || snap > bestSnapY) bestSnapY = snap;
      }
    }
  }

  if (bestSnapY !== null) {
    p.y = bestSnapY;
    p.vy = 0;
    if (dy > 0) {
      p.jumpsLeft = p.maxJumps;
      p.coyoteTimer = COYOTE_TIME;
      return true;
    }
  }

  return false;
}

function depenetratePlayer(state: GameState, p: PlayerState): void {
  const halfW = p.width / 2;
  const halfH = p.height / 2;

  for (let pass = 0; pass < 2; pass++) {
    const leftTile = Math.floor((p.x - halfW + 0.5) / TILE_SIZE);
    const rightTile = Math.floor((p.x + halfW - 0.5) / TILE_SIZE);
    const topTile = Math.floor((p.y - halfH + 0.5) / TILE_SIZE);
    const bottomTile = Math.floor((p.y + halfH - 0.5) / TILE_SIZE);

    let bestMoveX = 0;
    let bestMoveY = 0;
    let bestDepth = Infinity;

    for (let gy = topTile; gy <= bottomTile; gy++) {
      for (let gx = leftTile; gx <= rightTile; gx++) {
        if (!state.blocks[blockKey(gx, gy)]) continue;
        const tileCenterX = gx * TILE_SIZE + TILE_SIZE / 2;
        const tileCenterY = gy * TILE_SIZE + TILE_SIZE / 2;
        const dx = p.x - tileCenterX;
        const dy = p.y - tileCenterY;
        const overlapX = halfW + TILE_SIZE / 2 - Math.abs(dx);
        const overlapY = halfH + TILE_SIZE / 2 - Math.abs(dy);
        if (overlapX > 0.25 && overlapY > 0.25) {
          if (overlapY <= overlapX && overlapY < bestDepth) {
            bestDepth = overlapY;
            bestMoveX = 0;
            bestMoveY = dy <= 0 ? -(overlapY) : overlapY;
          } else if (overlapX < overlapY && overlapX < bestDepth) {
            bestDepth = overlapX;
            bestMoveX = dx <= 0 ? -(overlapX) : overlapX;
            bestMoveY = 0;
          }
        }
      }
    }

    if (bestDepth === Infinity) break;

    if (bestMoveY !== 0) {
      p.y += bestMoveY;
      if (bestMoveY < 0 && p.vy >= 0) {
        p.vy = 0;
        p.onGround = true;
        p.jumpsLeft = p.maxJumps;
        p.coyoteTimer = COYOTE_TIME;
      } else if (bestMoveY > 0 && p.vy < 0) {
        p.vy = 0;
      }
    } else if (bestMoveX !== 0) {
      p.x += bestMoveX;
      p.vx = 0;
    }
  }
}

function moveAndCollidePlayer(state: GameState, p: PlayerState, dt: number): void {
  const dispX = Math.abs(p.vx * dt);
  const dispY = Math.abs(p.vy * dt);
  const steps = Math.max(1, Math.ceil(Math.max(dispX, dispY) / 5));
  const stepDt = dt / steps;

  let anyLanded = false;
  for (let s = 0; s < steps; s++) {
    const stepDx = p.vx * stepDt;
    p.x += stepDx;
    resolveBlockCollisionX(state, p, stepDx);

    const stepDy = p.vy * stepDt;
    p.y += stepDy;
    if (resolveBlockCollisionY(state, p, stepDy)) {
      anyLanded = true;
    }
  }

  p.onGround = anyLanded;
  if (!anyLanded) {
    // Check 1px below feet so standing still on a block preserves onGround
    const footGy = Math.floor((p.y + p.height / 2 + 1) / TILE_SIZE);
    const leftGx = Math.floor((p.x - p.width / 2 + 2) / TILE_SIZE);
    const rightGx = Math.floor((p.x + p.width / 2 - 2) / TILE_SIZE);
    for (let gx = leftGx; gx <= rightGx; gx++) {
      if (state.blocks[blockKey(gx, footGy)] && p.vy >= 0) {
        p.onGround = true;
        p.jumpsLeft = p.maxJumps;
        p.coyoteTimer = COYOTE_TIME;
        break;
      }
    }
  }

  depenetratePlayer(state, p);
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

  if (attacker && attacker.id !== target.id && isPvpProtected(state)) {
    return;
  }

  if (target.invulnTimer > 0) {
    return;
  }

  // Enter combat (breaks Scout invisibility on both sides)
  target.invisTimer = 0;
  if (attacker && attacker.id !== target.id) {
    target.combatTimer = 3.5;
    attacker.combatTimer = 3.5;
    attacker.invisTimer = 0;
  }

  const dmgResist = getDamageResist(target);
  let remainingDmg = rawDamage * (1 - dmgResist);
  if (target.armor > 0 && remainingDmg > 0) {
    const absorbed = Math.min(target.armor, remainingDmg);
    target.armor = round2(target.armor - absorbed);
    remainingDmg -= absorbed;
  }

  target.hp = Math.max(0, round2(target.hp - remainingDmg));
  target.hitFlash = 0.22;

  const resist = 1 - getKnockbackResist(target);
  target.vx = kbX * resist;
  target.vy = Math.min(target.vy, 0) + kbY * resist;
  target.onGround = false;

  if (attacker && attacker.id !== target.id) {
    target.lastHitBy = attacker.id;
    target.lastHitTimer = 7.0;
    attacker.damageDealt = round2(attacker.damageDealt + Math.max(rawDamage * (1 - dmgResist), 0.5));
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

export function computeBombLaunch(
  playerVx: number,
  ax: number,
  ay: number,
  charge: number
): { vx: number; vy: number; fuse: number; speed: number } {
  const c = Math.max(0, Math.min(1, charge));
  const speed = 220 + Math.pow(c, 0.95) * 760;
  // Progressive upward lift ensures charged horizontal throws clear nearby island cliffs cleanly
  const lift = 175 + c * 285;
  const vx = ax * speed + playerVx * 0.2;
  const vy =
    ay > 0.35
      ? ay * speed
      : Math.min(-140 - c * 140, ay * speed - lift);
  const fuse = 1.15 + c * 0.9;
  return { vx, vy, fuse, speed };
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

  const tileCenterX = gx * TILE_SIZE + TILE_SIZE / 2;
  const tileCenterY = gy * TILE_SIZE + TILE_SIZE / 2;
  if (Math.hypot(tileCenterX - player.x, tileCenterY - player.y) > BUILD_REACH + TILE_SIZE * 0.65) {
    return { gx, gy, valid: false };
  }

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

  // Strict full-hitbox check (prevents placing blocks inside any player and causing phasing/locks)
  for (const other of state.players) {
    if (!other.alive) continue;
    const pLeft = other.x - other.width / 2 - 1;
    const pRight = other.x + other.width / 2 + 1;
    const pTop = other.y - other.height / 2 - 1;
    const pBottom = other.y + other.height / 2 + 1;
    if (tileRight > pLeft && tileLeft < pRight && tileBottom > pTop && tileTop < pBottom) {
      return { gx, gy, valid: false };
    }
  }

  return { gx, gy, valid: true };
}

function detonateBomb(state: GameState, bomb: BombEntity): void {
  const owner = state.players.find((p) => p.id === bomb.ownerId) ?? null;
  pushEvent(state, 'bomb_explode', bomb.x, bomb.y, bomb.ownerId, undefined, bomb.color);

  const minGx = Math.floor((bomb.x - bomb.radius) / TILE_SIZE);
  const maxGx = Math.floor((bomb.x + bomb.radius) / TILE_SIZE);
  const minGy = Math.floor((bomb.y - bomb.radius) / TILE_SIZE);
  const maxGy = Math.floor((bomb.y + bomb.radius) / TILE_SIZE);

  for (let gy = minGy; gy <= maxGy; gy++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const cx = gx * TILE_SIZE + TILE_SIZE / 2;
      const cy = gy * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(cx - bomb.x, cy - bomb.y) <= bomb.radius) {
        damageBlock(state, blockKey(gx, gy), 4);
      }
    }
  }

  const protectedPvp = isPvpProtected(state);

  for (const p of state.players) {
    if (!p.alive) continue;
    if (protectedPvp) continue;
    const dx = p.x - bomb.x;
    const dy = p.y - bomb.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= bomb.radius + 16) {
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      const falloff = Math.max(0.55, 1 - dist / (bomb.radius + 24));
      const kbBoost = bomb.knockbackMult || 1;
      applyDamageToPlayer(
        state,
        p,
        owner,
        bomb.damage,
        nx * 540 * falloff * kbBoost,
        (ny * 420 - 240) * falloff * kbBoost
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
    player.voidBounceCd = 0.45;
    pushEvent(state, 'revive', player.x, player.y, player.id, 'PHOENIX REVIVE!', '#FBBF24');
    return;
  }

  player.alive = false;
  player.hp = 0;
  player.bombCharging = false;
  player.bombCharge = 0;
  player.deaths += 1;
  player.roundDeaths += 1;

  if (player.lastHitBy && player.lastHitTimer > 0) {
    const killer = state.players.find((p) => p.id === player.lastHitBy);
    if (killer && killer.id !== player.id) {
      killer.kills += 1;
      killer.roundKills += 1;
      const vamp = countRune(killer.runes, 'vampiric_edge');
      if (vamp > 0 && killer.alive) {
        killer.hp = Math.min(killer.maxHp, round2(killer.hp + vamp * 3));
        pushEvent(state, 'heal', killer.x, killer.y, killer.id, `+${vamp * 3} HP`, '#FB7185');
      }
    }
  }

  pushEvent(state, 'ko', player.x, player.y, player.id, `${player.name} KO!`, '#EF4444');
}

function handleVoidContact(state: GameState, p: PlayerState): void {
  if (p.voidBounceCd > 0) return;

  // Cleric 5s Invulnerability: cannot die from Void and launches high back into the air
  if (p.invulnTimer > 0) {
    p.y = state.voidY - p.height / 2 - 8;
    p.vy = -790;
    p.jumpsLeft = p.maxJumps;
    p.voidBounceCd = 0.45;
    pushEvent(state, 'void_bounce', p.x, state.voidY - 12, p.id, 'SANCTUARY LAUNCH!', '#FBBF24');
    return;
  }

  // Cleric Class Trait: must touch the Void twice per round to die from it
  if (p.character === 'cleric') {
    p.voidTouches += 1;
    if (p.voidTouches === 1) {
      p.y = state.voidY - p.height / 2 - 8;
      p.vy = -740;
      p.jumpsLeft = p.maxJumps;
      p.voidBounceCd = 0.45;
      pushEvent(state, 'void_bounce', p.x, state.voidY - 12, p.id, 'VOID GRACE (1/2)', '#F59E0B');
      return;
    }
    eliminateOrRevive(state, p, true);
    return;
  }

  // General Void Bounce feature: touching the Void deals 6 Void damage and launches you up if you survive
  const voidDmg = 6;
  if (p.hp > voidDmg) {
    p.hp = round2(p.hp - voidDmg);
    p.hitFlash = 0.28;
    p.y = state.voidY - p.height / 2 - 8;
    p.vy = -700;
    p.jumpsLeft = p.maxJumps;
    p.voidBounceCd = 0.45;
    pushEvent(state, 'void_bounce', p.x, state.voidY - 12, p.id, 'VOID BOUNCE -6 HP', '#A855F7');
    return;
  }

  eliminateOrRevive(state, p, true);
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

    // Shared camera ceiling tracks rising fights and can ONLY move upwards (more negative Y)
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
    const desiredCeiling = Math.min(-420, Math.max(lowestAliveY - 460, state.voidY - 760));
    if (desiredCeiling < state.ceilingY) {
      state.ceilingY += (desiredCeiling - state.ceilingY) * Math.min(1, clampedDt * 4.5);
    }
  }

  generateHigherIslandsIfNeeded(state, state.ceilingY - 240);

  for (const shrine of state.shrines) {
    if (shrine.cooldown > 0) {
      shrine.cooldown = Math.max(0, shrine.cooldown - clampedDt);
    }
  }

  const protectedPvp = isPvpProtected(state);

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
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - clampedDt);
    if (p.invisTimer > 0) p.invisTimer = Math.max(0, p.invisTimer - clampedDt);
    if (p.knightBuffTimer > 0) p.knightBuffTimer = Math.max(0, p.knightBuffTimer - clampedDt);
    if (p.combatTimer > 0) p.combatTimer = Math.max(0, p.combatTimer - clampedDt);
    if (p.voidBounceCd > 0) p.voidBounceCd = Math.max(0, p.voidBounceCd - clampedDt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - clampedDt);
    if (p.lastHitTimer > 0) p.lastHitTimer = Math.max(0, p.lastHitTimer - clampedDt);
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - clampedDt);

    // Merchant passive: +1 Shard every 7 seconds
    if (p.character === 'merchant') {
      p.shardRegenTimer += clampedDt;
      if (p.shardRegenTimer >= 7.0) {
        p.shardRegenTimer -= 7.0;
        p.shards += 1;
        pushEvent(state, 'pickup', p.x, p.y - 16, p.id, '+1 SHARD', '#22D3EE');
      }
    }

    // Passive Regen Aura rune
    const regenStacks = countRune(p.runes, 'regen_aura');
    if (regenStacks > 0 && p.hp < p.maxHp) {
      p.regenTimer += clampedDt;
      const interval = 6 / regenStacks;
      if (p.regenTimer >= interval) {
        p.regenTimer = 0;
        p.hp = Math.min(p.maxHp, round2(p.hp + 1));
        pushEvent(state, 'heal', p.x, p.y - 16, p.id, '+1 HP', '#34D399');
      }
    }

    // Slow passive building block trickle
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
          if (p.invisTimer <= 0) {
            pushEvent(state, 'jump', p.x, p.y + p.height / 2, p.id);
          }
        } else if (p.jumpsLeft > 0) {
          p.vy = AIR_JUMP_VELOCITY;
          p.jumpsLeft -= 1;
          if (p.invisTimer <= 0) {
            pushEvent(state, 'jump', p.x, p.y + p.height / 2, p.id, undefined, '#E2E8F0');
          }
        }
      }

      // Fast fall
      if (input.down && !p.onGround && p.vy < 460) {
        p.vy += GRAVITY * 0.9 * clampedDt;
      }
    }

    if (p.dashTimer <= 0) {
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * clampedDt);
    }

    // Sub-stepped movement & collision (prevents block-phasing / tunneling)
    moveAndCollidePlayer(state, p, clampedDt);

    // Enforce shared playable ceiling
    if (p.y - p.height / 2 < state.ceilingY) {
      p.y = state.ceilingY + p.height / 2;
      if (p.vy < 0) p.vy = 0;
    }

    // Actions
    if (input) {
      // Standard Punch (1 base dmg + knockback + block dmg, range matched to jump height)
      if (input.punchPressed && p.punchCd <= 0) {
        p.punchCd = PUNCH_COOLDOWN;
        p.punchAnim = 0.22;
        p.invisTimer = 0;
        const { ax, ay } = computeAimUnit(p, input);
        p.punchAimX = ax;
        p.punchAimY = ay;
        if (Math.abs(ax) > 0.15) p.facing = ax >= 0 ? 1 : -1;

        const hasTempest = countRune(p.runes, 'tempest_fist') > 0;
        const titanStacks = countRune(p.runes, 'titan_knuckles');
        const punchDmg = PUNCH_BASE_DAMAGE + titanStacks;
        const knightSurge = p.knightBuffTimer > 0 ? 1.6 : 1.0;
        const kbMult = (1 + titanStacks * 0.3 + (hasTempest ? 0.4 : 0)) * knightSurge;
        const reach = hasTempest ? PUNCH_RANGE + 32 : PUNCH_RANGE;

        const fxX = p.x + ax * Math.min(reach * 0.55, 58);
        const fxY = p.y + ay * Math.min(reach * 0.55, 58);
        pushEvent(
          state,
          'punch',
          fxX,
          fxY,
          p.id,
          undefined,
          hasTempest ? '#06B6D4' : p.knightBuffTimer > 0 ? '#60A5FA' : p.accentColor
        );

        // Hit opponents inside punch range (disabled during PvP grace)
        if (!protectedPvp) {
          for (const other of state.players) {
            if (other.id === p.id || !other.alive) continue;
            const dx = other.x - p.x;
            const dy = other.y - p.y;
            const dist = Math.hypot(dx, dy);
            const inArc = dist <= 32 || (dist > 0 && (dx * ax + dy * ay) / dist >= -0.25);
            if (dist <= reach && inArc) {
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
        }

        // Hit destructible blocks along the extended punch reach
        let hitBlockKey: string | null = null;
        for (const stepDist of [24, 52, 80, Math.max(88, reach - 12)]) {
          const blkGx = Math.floor((p.x + ax * stepDist) / TILE_SIZE);
          const blkGy = Math.floor((p.y + ay * stepDist) / TILE_SIZE);
          const k = blockKey(blkGx, blkGy);
          if (state.blocks[k]) {
            hitBlockKey = k;
            break;
          }
        }
        if (hitBlockKey) {
          damageBlock(state, hitBlockKey, punchDmg);
        } else {
          const frontKey = blockKey(
            Math.floor((p.x + p.facing * 26) / TILE_SIZE),
            Math.floor(p.y / TILE_SIZE)
          );
          if (state.blocks[frontKey]) {
            damageBlock(state, frontKey, punchDmg);
          }
        }
      }

      // Build Block (strictly non-overlapping)
      if (input.buildPressed && p.blocks > 0) {
        const preview = getBuildPreviewTile(state, p, input);
        if (preview.valid) {
          const k = blockKey(preview.gx, preview.gy);
          state.blocks[k] = {
            key: k,
            gx: preview.gx,
            gy: preview.gy,
            type: 'player_block',
            hp: PLAYER_BLOCK_HP,
            maxHp: PLAYER_BLOCK_HP,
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

      // Charge & Throw Bomb
      if (p.bombCd > 0) {
        p.bombCharging = false;
        p.bombCharge = 0;
      } else if (!p.isBot && input.bombHeld) {
        p.bombCharging = true;
        p.bombCharge = Math.min(1, p.bombCharge + clampedDt / BOMB_CHARGE_DURATION);
      } else if ((p.bombCharging && !input.bombHeld) || input.bombPressed) {
        const charge = p.bombCharging ? p.bombCharge : p.isBot ? 0.4 : 0.08;
        p.bombCharging = false;
        p.bombCharge = 0;
        p.invisTimer = 0;
        const fuseStacks = countRune(p.runes, 'demolition_fuse');
        p.bombCd = BOMB_COOLDOWN * (fuseStacks > 0 ? Math.pow(0.7, fuseStacks) : 1);
        const { ax, ay } = computeAimUnit(p, input);
        const launch = computeBombLaunch(p.vx, ax, ay, charge);
        state.bombs.push({
          id: nextUid('bomb'),
          ownerId: p.id,
          x: p.x + ax * 14,
          y: p.y - 6,
          vx: launch.vx,
          vy: launch.vy,
          fuse: launch.fuse,
          radius: 90 + fuseStacks * 26,
          damage: 2 + fuseStacks,
          knockbackMult: p.knightBuffTimer > 0 ? 1.5 : 1.0,
          color: p.accentColor,
        });
      }

      // Reworked Class Abilities
      if (input.abilityPressed && p.abilityCd <= 0) {
        if (p.character === 'cleric') {
          p.abilityCd = 14;
          p.invulnTimer = 5;
          pushEvent(state, 'heal', p.x, p.y - 16, p.id, 'SANCTUARY 5s!', '#F59E0B');
        } else if (p.character === 'knight') {
          p.abilityCd = 12;
          p.knightBuffTimer = 7;
          pushEvent(state, 'dash', p.x, p.y - 16, p.id, 'IRON SURGE 7s!', '#93C5FD');
        } else if (p.character === 'merchant') {
          if (p.shards >= 2) {
            p.shards -= 2;
            p.abilityCd = 5;
            p.invisTimer = 0;
            const { ax, ay } = computeAimUnit(p, input);
            if (Math.abs(ax) > 0.15) p.facing = ax >= 0 ? 1 : -1;
            const launchX = p.x + ax * 12;
            const launchY = p.y - 6;
            state.projectiles.push({
              id: nextUid('proj'),
              ownerId: p.id,
              kind: 'shard',
              x: launchX,
              y: launchY,
              vx: ax * 540 + p.vx * 0.15,
              vy: ay * 540 - 20,
              radius: 12,
              damage: 2,
              knockback: 540,
              ttl: 1.8,
              color: '#22D3EE',
            });
            pushEvent(state, 'shard_throw', launchX, launchY, p.id, 'SHARD TOSS', '#22D3EE');
          } else {
            pushEvent(state, 'pickup', p.x, p.y - 18, p.id, 'NEED 2 SHARDS', '#FBBF24');
          }
        } else if (p.character === 'scout') {
          if (p.combatTimer > 0) {
            pushEvent(state, 'pickup', p.x, p.y - 18, p.id, 'IN COMBAT!', '#FCA5A5');
          } else {
            p.abilityCd = 10;
            p.invisTimer = 5;
            pushEvent(state, 'dash', p.x, p.y - 16, p.id, 'PHANTOM CLOAK', '#FCA5A5');
          }
        }
      }

      // Spin Rune Shrine
      if (input.spinPressed && p.shards >= RUNE_SPIN_COST) {
        for (const shrine of state.shrines) {
          if (shrine.cooldown > 0 || shrine.spinsUsed >= shrine.maxSpins) continue;
          const dist = Math.hypot(shrine.x - p.x, shrine.y - 16 - p.y);
          if (dist <= 64) {
            p.shards -= RUNE_SPIN_COST;
            p.invisTimer = 0;
            shrine.cooldown = 3.5;
            shrine.spinsUsed += 1;
            const rolled = rollRuneForPlayer(p.character, p.runes);
            p.runes.push(rolled.id);
            p.activeSpin = { runeId: rolled.id, timer: 3.3, seq: state.eventSeq + 1 };

            if (rolled.id === 'vital_heart') {
              p.maxHp += 3;
              p.hp = round2(Math.min(p.maxHp, p.hp + 3));
            } else if (rolled.id === 'sky_boots') {
              p.maxJumps += 1;
              p.jumpsLeft += 1;
            } else if (rolled.id === 'masonry_kit') {
              p.blocks = Math.min(MAX_BLOCKS_CARRY, p.blocks + 14);
            } else if (rolled.id === 'iron_bulwark') {
              p.armor = round2(p.armor + 2);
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

    if (p.hp <= 0) {
      eliminateOrRevive(state, p, false);
    } else if (outOfBounds) {
      if (p.invulnTimer > 0) {
        p.x = Math.sign(p.x) * (ARENA_HALF_WIDTH + 100);
        p.vx = -Math.sign(p.x) * 420;
        p.vy = -420;
        pushEvent(state, 'void_bounce', p.x, p.y, p.id, 'WARD BOUNCE!', '#FBBF24');
      } else {
        eliminateOrRevive(state, p, true);
      }
    } else if (hitVoid) {
      handleVoidContact(state, p);
    }
  }

  // Update Shard Projectiles (sub-stepped collision)
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.ttl -= clampedDt;
    pr.vy = Math.min(MAX_FALL_SPEED, pr.vy + GRAVITY * 0.18 * clampedDt);

    const pDisp = Math.max(Math.abs(pr.vx * clampedDt), Math.abs(pr.vy * clampedDt));
    const pSteps = Math.max(1, Math.ceil(pDisp / 8));
    const pDt = clampedDt / pSteps;
    const owner = state.players.find((pl) => pl.id === pr.ownerId) ?? null;

    let destroy = pr.ttl <= 0;

    for (let s = 0; s < pSteps && !destroy; s++) {
      pr.x += pr.vx * pDt;
      pr.y += pr.vy * pDt;

      if (pr.y > state.voidY + 40 || Math.abs(pr.x) > ARENA_HALF_WIDTH + 200) {
        destroy = true;
        break;
      }

      const gx = Math.floor(pr.x / TILE_SIZE);
      const gy = Math.floor(pr.y / TILE_SIZE);
      const hitKey = blockKey(gx, gy);
      if (state.blocks[hitKey]) {
        damageBlock(state, hitKey, 2);
        pushEvent(state, 'block_break', pr.x, pr.y, pr.ownerId, undefined, '#22D3EE');
        destroy = true;
        break;
      }

      if (!protectedPvp) {
        for (const target of state.players) {
          if (!target.alive || target.id === pr.ownerId) continue;
          if (
            Math.abs(target.x - pr.x) <= target.width / 2 + pr.radius &&
            Math.abs(target.y - pr.y) <= target.height / 2 + pr.radius
          ) {
            const dirX = Math.sign(pr.vx || 1);
            const kbBoost = owner && owner.knightBuffTimer > 0 ? 1.5 : 1.0;
            applyDamageToPlayer(
              state,
              target,
              owner,
              pr.damage,
              dirX * pr.knockback * kbBoost,
              -270 * kbBoost
            );
            pushEvent(state, 'punch', pr.x, pr.y, pr.ownerId, 'SHARD HIT!', '#22D3EE');
            destroy = true;
            break;
          }
        }
      }
    }

    if (destroy) {
      state.projectiles.splice(i, 1);
    }
  }

  // Update Bombs (sub-stepped block collision + Void bounce + opponent-only contact detonation)
  for (let i = state.bombs.length - 1; i >= 0; i--) {
    const b = state.bombs[i];
    b.fuse -= clampedDt;
    b.vy = Math.min(MAX_FALL_SPEED, b.vy + GRAVITY * BOMB_GRAVITY_FACTOR * clampedDt);

    const bombR = 6;
    const bDisp = Math.max(Math.abs(b.vx * clampedDt), Math.abs(b.vy * clampedDt));
    const bSteps = Math.max(1, Math.ceil(bDisp / 5));
    const bDt = clampedDt / bSteps;

    for (let s = 0; s < bSteps; s++) {
      b.x += b.vx * bDt;
      const minGxX = Math.floor((b.x - bombR + 0.01) / TILE_SIZE);
      const maxGxX = Math.floor((b.x + bombR - 0.01) / TILE_SIZE);
      const minGyX = Math.floor((b.y - bombR + 1) / TILE_SIZE);
      const maxGyX = Math.floor((b.y + bombR - 1) / TILE_SIZE);
      let hitX = false;
      for (let gy = minGyX; gy <= maxGyX && !hitX; gy++) {
        for (let gx = minGxX; gx <= maxGxX; gx++) {
          if (state.blocks[blockKey(gx, gy)]) {
            if (b.vx > 0) {
              b.x = gx * TILE_SIZE - bombR;
            } else if (b.vx < 0) {
              b.x = (gx + 1) * TILE_SIZE + bombR;
            }
            b.vx = -b.vx * 0.18;
            hitX = true;
            break;
          }
        }
      }

      b.y += b.vy * bDt;
      const minGxY = Math.floor((b.x - bombR + 1) / TILE_SIZE);
      const maxGxY = Math.floor((b.x + bombR - 1) / TILE_SIZE);
      const minGyY = Math.floor((b.y - bombR + 0.01) / TILE_SIZE);
      const maxGyY = Math.floor((b.y + bombR - 0.01) / TILE_SIZE);
      let hitY = false;
      for (let gy = minGyY; gy <= maxGyY && !hitY; gy++) {
        for (let gx = minGxY; gx <= maxGxY; gx++) {
          if (state.blocks[blockKey(gx, gy)]) {
            if (b.vy > 0) {
              b.y = gy * TILE_SIZE - bombR;
              if (Math.abs(b.vy) > 95) {
                b.vy = -b.vy * 0.42;
                b.vx *= 0.78;
              } else {
                b.vy = 0;
                b.vx *= 0.88;
              }
            } else if (b.vy < 0) {
              b.y = (gy + 1) * TILE_SIZE + bombR;
              b.vy = Math.abs(b.vy) * 0.35;
              b.vx *= 0.82;
            }
            hitY = true;
            break;
          }
        }
      }
    }

    if (b.y > state.voidY - 4 && !b.voidBounced) {
      b.voidBounced = true;
      b.y = state.voidY - 6;
      b.vy = -420;
      b.vx *= 0.8;
      pushEvent(state, 'void_bounce', b.x, state.voidY - 8, b.ownerId, undefined, '#A855F7');
    }

    let explode = b.fuse <= 0 || (b.voidBounced && b.y > state.voidY + 24);

    if (!explode && !protectedPvp) {
      for (const p of state.players) {
        if (!p.alive || p.id === b.ownerId) continue;
        if (Math.hypot(p.x - b.x, p.y - b.y) < 22) {
          explode = true;
          break;
        }
      }
    }

    if (explode) {
      detonateBomb(state, b);
      state.bombs.splice(i, 1);
    }
  }

  // Update Drops & Pickups (with Void surface bounce!)
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i];
    d.ttl -= clampedDt;
    d.vy = Math.min(500, d.vy + GRAVITY * 0.6 * clampedDt);
    d.x += d.vx * clampedDt;
    d.y += d.vy * clampedDt;
    d.vx *= 0.94;

    if (d.y > state.voidY - 4 && !d.voidBounced) {
      d.voidBounced = true;
      d.y = state.voidY - 8;
      d.vy = -340;
    }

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
          p.hp = Math.min(p.maxHp, round2(p.hp + d.amount));
          pushEvent(state, 'heal', p.x, p.y - 12, p.id, `+${d.amount} HP`, '#FB7185');
        }
        collected = true;
        break;
      }
    }

    if (collected || d.ttl <= 0 || (d.voidBounced && d.y > state.voidY + 30)) {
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
          p.voidTouches = 0;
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
