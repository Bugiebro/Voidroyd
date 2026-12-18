import type { GameState, PlayerInput, PlayerState } from './types.ts';
import { ARENA_HALF_WIDTH, PUNCH_RANGE, RUNE_SPIN_COST, TILE_SIZE } from './constants.ts';
import { blockKey } from './mapGen.ts';
import { isPvpProtected } from './engine.ts';

export interface BotMemory {
  decisionTimer: number;
  targetX: number;
  targetY: number;
  wanderDir: 1 | -1;
  stuckTimer: number;
  lastX: number;
  escapeDir?: -1 | 0 | 1;
  escapeTimer?: number;
}

export function createEmptyInput(): PlayerInput {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    punchPressed: false,
    buildPressed: false,
    bombPressed: false,
    bombHeld: false,
    abilityPressed: false,
    spinPressed: false,
    aimX: 0,
    aimY: 0,
    hasAim: false,
  };
}

function hasSolidTileBelow(state: GameState, x: number, y: number): boolean {
  const gx = Math.floor(x / TILE_SIZE);
  const gy = Math.floor((y + 18) / TILE_SIZE);
  return Boolean(
    state.blocks[blockKey(gx, gy)] ||
      state.blocks[blockKey(gx, gy + 1)] ||
      state.blocks[blockKey(gx, gy + 2)]
  );
}

function hasCeilingAbove(state: GameState, x: number, y: number, tilesUp = 4): boolean {
  const gxLeft = Math.floor((x - 11) / TILE_SIZE);
  const gxRight = Math.floor((x + 11) / TILE_SIZE);
  const baseGy = Math.floor((y - 20) / TILE_SIZE);

  for (let dy = 0; dy <= tilesUp; dy++) {
    for (let gx = gxLeft; gx <= gxRight; gx++) {
      if (state.blocks[blockKey(gx, baseGy - dy)]) {
        return true;
      }
    }
  }
  return false;
}

function hasWallAhead(state: GameState, x: number, y: number, dir: 1 | -1): boolean {
  const gx = Math.floor((x + dir * 20) / TILE_SIZE);
  const gyHead = Math.floor((y - 12) / TILE_SIZE);
  const gyFeet = Math.floor((y + 10) / TILE_SIZE);
  return Boolean(state.blocks[blockKey(gx, gyHead)] || state.blocks[blockKey(gx, gyFeet)]);
}

function findCeilingEscapeDir(state: GameState, bot: PlayerState): -1 | 1 {
  const startGx = Math.floor(bot.x / TILE_SIZE);
  const baseGy = Math.floor((bot.y - 20) / TILE_SIZE);

  let leftDist = 999;
  let rightDist = 999;

  for (let offset = 1; offset <= 10; offset++) {
    const gxL = startGx - offset;
    const gxR = startGx + offset;
    let blockedL = false;
    let blockedR = false;

    for (let dy = 0; dy <= 4; dy++) {
      if (state.blocks[blockKey(gxL, baseGy - dy)]) blockedL = true;
      if (state.blocks[blockKey(gxR, baseGy - dy)]) blockedR = true;
    }

    if (!blockedL && leftDist === 999 && Math.abs(gxL * TILE_SIZE) < ARENA_HALF_WIDTH - 48) {
      leftDist = offset;
    }
    if (!blockedR && rightDist === 999 && Math.abs(gxR * TILE_SIZE) < ARENA_HALF_WIDTH - 48) {
      rightDist = offset;
    }
  }

  if (leftDist === 999 && rightDist === 999) {
    return bot.x > 0 ? -1 : 1;
  }
  if (leftDist < rightDist) return -1;
  if (rightDist < leftDist) return 1;
  return bot.x > 0 ? -1 : 1;
}

export function computeBotInput(
  state: GameState,
  bot: PlayerState,
  dt: number,
  mem: BotMemory
): PlayerInput {
  const input = createEmptyInput();
  if (!bot.alive || state.phase !== 'FIGHTING') return input;

  mem.decisionTimer -= dt;
  mem.escapeTimer = Math.max(0, (mem.escapeTimer ?? 0) - dt);

  if (Math.abs(bot.x - mem.lastX) < 14 * dt) {
    mem.stuckTimer += dt;
  } else {
    mem.stuckTimer = 0;
  }
  mem.lastX = bot.x;

  const protectedPvp = isPvpProtected(state);

  // Find nearest visible living opponent (never target players during 5s PvP grace)
  let nearestEnemy: PlayerState | null = null;
  let nearestEnemyDist = Infinity;
  if (!protectedPvp) {
    for (const other of state.players) {
      if (other.id === bot.id || !other.alive || other.invisTimer > 0) continue;
      const d = Math.hypot(other.x - bot.x, other.y - bot.y);
      if (d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemy = other;
      }
    }
  }

  // Find nearest usable Rune Shrine inside playable ceiling
  let nearestShrine: { x: number; y: number; dist: number } | null = null;
  if (bot.shards >= RUNE_SPIN_COST) {
    for (const shrine of state.shrines) {
      if (shrine.cooldown > 0 || shrine.spinsUsed >= shrine.maxSpins) continue;
      if (shrine.y > state.voidY - 70 || shrine.y < state.ceilingY + 48) continue;
      const d = Math.hypot(shrine.x - bot.x, shrine.y - bot.y);
      if (!nearestShrine || d < nearestShrine.dist) {
        nearestShrine = { x: shrine.x, y: shrine.y, dist: d };
      }
    }
  }

  // Find nearest drop
  let nearestDrop: { x: number; y: number; dist: number } | null = null;
  for (const drop of state.drops) {
    if (drop.y > state.voidY - 50) continue;
    const d = Math.hypot(drop.x - bot.x, drop.y - bot.y);
    if (d < 260 && (!nearestDrop || d < nearestDrop.dist)) {
      nearestDrop = { x: drop.x, y: drop.y, dist: d };
    }
  }

  const voidDanger = state.voidActive && bot.y > state.voidY - 210;
  const criticalVoid = bot.y > state.voidY - 115;

  if (voidDanger) {
    let higherSpot: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (const shrine of state.shrines) {
      if (
        shrine.y < bot.y - 36 &&
        shrine.y < state.voidY - 110 &&
        shrine.y > state.ceilingY + 48
      ) {
        const score = Math.abs(shrine.x - bot.x) + (bot.y - shrine.y) * 0.55;
        if (score < bestScore) {
          bestScore = score;
          higherSpot = { x: shrine.x, y: shrine.y };
        }
      }
    }
    if (higherSpot) {
      mem.targetX = higherSpot.x;
      mem.targetY = higherSpot.y;
    } else {
      mem.targetX = bot.x > 0 ? -120 : 120;
      mem.targetY = Math.max(state.ceilingY + 80, bot.y - 180);
    }
  } else if (nearestShrine && nearestShrine.dist < 420) {
    mem.targetX = nearestShrine.x;
    mem.targetY = nearestShrine.y;
    if (nearestShrine.dist < 56) {
      input.spinPressed = true;
    }
  } else if (nearestDrop && nearestDrop.dist < 180) {
    mem.targetX = nearestDrop.x;
    mem.targetY = nearestDrop.y;
  } else if (nearestEnemy && !protectedPvp) {
    mem.targetX = nearestEnemy.x;
    mem.targetY = nearestEnemy.y;
  } else {
    if (mem.decisionTimer <= 0) {
      mem.decisionTimer = 1.6;
      mem.wanderDir = Math.random() > 0.5 ? 1 : -1;
    }
    mem.targetX = mem.wanderDir * 240;
    mem.targetY = bot.y;
  }

  // Detect if trapped underneath an overhanging island while trying to climb
  const ceilingBlocked = hasCeilingAbove(state, bot.x, bot.y, 4);
  const wantsClimb = mem.targetY < bot.y - 42;

  if (ceilingBlocked && (wantsClimb || mem.stuckTimer > 0.35)) {
    if ((mem.escapeTimer ?? 0) <= 0 || !mem.escapeDir) {
      mem.escapeDir = findCeilingEscapeDir(state, bot);
      mem.escapeTimer = 0.85;
    }
  }

  // Horizontal steering (prioritize escaping under-island overhang first!)
  if ((mem.escapeTimer ?? 0) > 0 && mem.escapeDir && ceilingBlocked) {
    input.left = mem.escapeDir === -1;
    input.right = mem.escapeDir === 1;
  } else {
    if (!ceilingBlocked) {
      mem.escapeTimer = 0;
      mem.escapeDir = 0;
    }
    const dx = mem.targetX - bot.x;
    if (dx > 18) input.right = true;
    else if (dx < -18) input.left = true;
  }

  const dir = input.right ? 1 : input.left ? -1 : bot.facing;
  const groundAhead = hasSolidTileBelow(state, bot.x + dir * 30, bot.y + 12);
  const groundUnder = hasSolidTileBelow(state, bot.x, bot.y + 12);
  const wallAhead = hasWallAhead(state, bot.x, bot.y, dir);
  const nearCeiling = bot.y <= state.ceilingY + 64;

  // Tunnel through horizontal wall blocks if stuck or boxed in
  if (wallAhead && bot.punchCd <= 0 && (ceilingBlocked || mem.stuckTimer > 0.25)) {
    input.punchPressed = true;
    input.aimX = bot.x + dir * 28;
    input.aimY = bot.y;
    input.hasAim = true;
  }

  if (!groundUnder && bot.vy > 40) {
    // Falling into open air: bridge or jump out
    if (bot.blocks > 0 && (criticalVoid || ceilingBlocked || Math.random() < 0.3)) {
      input.buildPressed = true;
      input.aimX = bot.x;
      input.aimY = bot.y + 34;
      input.hasAim = true;
    }
    if (!ceilingBlocked && !nearCeiling && bot.jumpsLeft > 0 && (bot.vy > 130 || criticalVoid)) {
      input.jumpPressed = true;
    }
  } else if (!groundAhead && (input.left || input.right)) {
    // Bridging horizontally out from under an island or across gaps
    if (bot.blocks > 1 && (ceilingBlocked || (Math.abs(mem.targetY - bot.y) < 95 && Math.random() < 0.45))) {
      input.buildPressed = true;
      input.aimX = bot.x + dir * 32;
      input.aimY = bot.y + 24;
      input.hasAim = true;
    } else if (!ceilingBlocked && !nearCeiling && (bot.onGround || (bot.jumpsLeft > 0 && bot.vy > 20))) {
      input.jumpPressed = true;
    }
  }

  // Climb only when overhead is clear and below shared ceiling
  if (wantsClimb && !ceilingBlocked && !nearCeiling) {
    if (bot.onGround) {
      input.jumpPressed = true;
    } else if (bot.jumpsLeft > 0 && bot.vy > 20) {
      input.jumpPressed = true;
    } else if (bot.blocks > 1 && bot.vy > 50 && Math.random() < 0.25) {
      input.buildPressed = true;
      input.aimX = bot.x;
      input.aimY = bot.y + 32;
      input.hasAim = true;
    }
  } else if (wallAhead && !ceilingBlocked && !nearCeiling && bot.onGround) {
    input.jumpPressed = true;
  }

  // Recovery if truly stalled
  if (mem.stuckTimer > 0.7) {
    if (!ceilingBlocked && !nearCeiling) {
      input.jumpPressed = true;
    } else {
      mem.escapeDir = findCeilingEscapeDir(state, bot);
      mem.escapeTimer = 0.9;
    }
    input.punchPressed = true;
    input.aimX = bot.x + dir * 32;
    input.aimY = bot.y;
    input.hasAim = true;
    mem.stuckTimer = 0;
  }

  // Combat actions against nearby enemy (never in first 5s PvP grace, slightly nerfed cadence & aim)
  if (nearestEnemy && !protectedPvp) {
    if (nearestEnemyDist < PUNCH_RANGE - 18 && bot.punchCd <= 0 && Math.random() < 0.45) {
      input.punchPressed = true;
      input.aimX = nearestEnemy.x + (Math.random() - 0.5) * 28;
      input.aimY = nearestEnemy.y + (Math.random() - 0.5) * 20;
      input.hasAim = true;
    } else if (
      nearestEnemyDist > 120 &&
      nearestEnemyDist < 340 &&
      bot.bombCd <= 0 &&
      Math.random() < 0.045
    ) {
      input.bombPressed = true;
      input.aimX = nearestEnemy.x + nearestEnemy.vx * 0.2 + (Math.random() - 0.5) * 44;
      input.aimY = nearestEnemy.y - 55 + (Math.random() - 0.5) * 32;
      input.hasAim = true;
    }

    if (bot.abilityCd <= 0) {
      if (
        bot.character === 'cleric' &&
        (criticalVoid || bot.hp <= 5 || (bot.combatTimer > 1.5 && nearestEnemyDist < 140))
      ) {
        input.abilityPressed = true;
      } else if (bot.character === 'knight' && nearestEnemyDist < 150 && Math.random() < 0.22) {
        input.abilityPressed = true;
      } else if (
        bot.character === 'merchant' &&
        bot.shards >= 2 &&
        nearestEnemyDist > 100 &&
        nearestEnemyDist < 360 &&
        Math.random() < 0.065
      ) {
        input.abilityPressed = true;
        input.aimX = nearestEnemy.x + nearestEnemy.vx * 0.12 + (Math.random() - 0.5) * 44;
        input.aimY = nearestEnemy.y + (Math.random() - 0.5) * 30;
        input.hasAim = true;
      } else if (
        bot.character === 'scout' &&
        bot.combatTimer <= 0 &&
        nearestEnemyDist > 140 &&
        nearestEnemyDist < 380 &&
        Math.random() < 0.06
      ) {
        input.abilityPressed = true;
      }
    }
  }

  if (!input.punchPressed && bot.punchCd <= 0 && bot.shards < RUNE_SPIN_COST) {
    const checkGx = Math.floor((bot.x + dir * 32) / TILE_SIZE);
    const checkGy = Math.floor(bot.y / TILE_SIZE);
    const adj = state.blocks[blockKey(checkGx, checkGy)];
    if (adj && adj.type === 'crystal') {
      input.punchPressed = true;
      input.aimX = checkGx * TILE_SIZE + 16;
      input.aimY = checkGy * TILE_SIZE + 16;
      input.hasAim = true;
    }
  }

  return input;
}
