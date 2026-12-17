import type { GameState, PlayerInput, PlayerState } from './types.ts';
import { RUNE_SPIN_COST, TILE_SIZE } from './constants.ts';
import { blockKey } from './mapGen.ts';

export interface BotMemory {
  decisionTimer: number;
  targetX: number;
  targetY: number;
  wanderDir: 1 | -1;
  stuckTimer: number;
  lastX: number;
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

export function computeBotInput(
  state: GameState,
  bot: PlayerState,
  dt: number,
  mem: BotMemory
): PlayerInput {
  const input = createEmptyInput();
  if (!bot.alive || state.phase !== 'FIGHTING') return input;

  mem.decisionTimer -= dt;
  if (Math.abs(bot.x - mem.lastX) < 12 * dt) {
    mem.stuckTimer += dt;
  } else {
    mem.stuckTimer = 0;
  }
  mem.lastX = bot.x;

  // Find nearest living opponent
  let nearestEnemy: PlayerState | null = null;
  let nearestEnemyDist = Infinity;
  for (const other of state.players) {
    if (other.id === bot.id || !other.alive) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      nearestEnemy = other;
    }
  }

  // Find nearest usable Rune Shrine
  let nearestShrine: { x: number; y: number; dist: number } | null = null;
  if (bot.shards >= RUNE_SPIN_COST) {
    for (const shrine of state.shrines) {
      if (shrine.cooldown > 0 || shrine.spinsUsed >= shrine.maxSpins) continue;
      if (shrine.y > state.voidY - 70) continue;
      const d = Math.hypot(shrine.x - bot.x, shrine.y - bot.y);
      if (!nearestShrine || d < nearestShrine.dist) {
        nearestShrine = { x: shrine.x, y: shrine.y, dist: d };
      }
    }
  }

  // Find nearest drop (shard or heart or block)
  let nearestDrop: { x: number; y: number; dist: number } | null = null;
  for (const drop of state.drops) {
    if (drop.y > state.voidY - 50) continue;
    const d = Math.hypot(drop.x - bot.x, drop.y - bot.y);
    if (d < 260 && (!nearestDrop || d < nearestDrop.dist)) {
      nearestDrop = { x: drop.x, y: drop.y, dist: d };
    }
  }

  // Determine urgency to climb above rising void
  const voidDanger = state.voidActive && bot.y > state.voidY - 190;
  const criticalVoid = bot.y > state.voidY - 105;

  // Choose target destination
  if (voidDanger) {
    // Look for an island/shrine higher up
    let higherSpot: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (const shrine of state.shrines) {
      if (shrine.y < bot.y - 40 && shrine.y < state.voidY - 120) {
        const score = Math.abs(shrine.x - bot.x) + (bot.y - shrine.y) * 0.5;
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
      mem.targetY = bot.y - 180;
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
  } else if (nearestEnemy) {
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

  // Horizontal steering
  const dx = mem.targetX - bot.x;
  if (dx > 18) input.right = true;
  else if (dx < -18) input.left = true;

  // Check if edge/gap ahead requires jump or block placement
  const dir = input.right ? 1 : input.left ? -1 : bot.facing;
  const groundAhead = hasSolidTileBelow(state, bot.x + dir * 28, bot.y + 12);
  const groundUnder = hasSolidTileBelow(state, bot.x, bot.y + 12);

  if (!groundUnder && bot.vy > 40) {
    // Falling into open air! Place a safety block below or jump
    if (bot.blocks > 0 && (criticalVoid || Math.random() < 0.25)) {
      input.buildPressed = true;
      input.aimX = bot.x;
      input.aimY = bot.y + 34;
      input.hasAim = true;
    }
    if (bot.jumpsLeft > 0 && (bot.vy > 140 || criticalVoid)) {
      input.jumpPressed = true;
    }
  } else if (!groundAhead && (input.left || input.right)) {
    // At ledge moving toward target across a gap: bridge with block or jump!
    if (bot.blocks > 2 && Math.abs(mem.targetY - bot.y) < 90 && Math.random() < 0.35) {
      input.buildPressed = true;
      input.aimX = bot.x + dir * 32;
      input.aimY = bot.y + 24;
      input.hasAim = true;
    } else if (bot.onGround || (bot.jumpsLeft > 0 && bot.vy > 20)) {
      input.jumpPressed = true;
    }
  }

  // Climb if target is higher up
  if (mem.targetY < bot.y - 52) {
    if (bot.onGround) {
      input.jumpPressed = true;
    } else if (bot.jumpsLeft > 0 && bot.vy > 20) {
      input.jumpPressed = true;
    } else if (bot.blocks > 1 && bot.vy > 50 && Math.random() < 0.22) {
      // Pillar upward!
      input.buildPressed = true;
      input.aimX = bot.x;
      input.aimY = bot.y + 32;
      input.hasAim = true;
    }
  }

  // Escape stuck wall
  if (mem.stuckTimer > 0.55) {
    input.jumpPressed = true;
    input.punchPressed = true;
    input.aimX = bot.x + dir * 36;
    input.aimY = bot.y;
    input.hasAim = true;
    mem.stuckTimer = 0;
  }

  // Combat actions against nearby enemy
  if (nearestEnemy) {
    const edx = nearestEnemy.x - bot.x;
    const edy = nearestEnemy.y - bot.y;
    if (nearestEnemyDist < 68 && bot.punchCd <= 0) {
      input.punchPressed = true;
      input.aimX = nearestEnemy.x;
      input.aimY = nearestEnemy.y;
      input.hasAim = true;
    } else if (
      nearestEnemyDist > 110 &&
      nearestEnemyDist < 340 &&
      bot.bombCd <= 0 &&
      Math.random() < 0.08
    ) {
      input.bombPressed = true;
      input.aimX = nearestEnemy.x + nearestEnemy.vx * 0.25;
      input.aimY = nearestEnemy.y - 60;
      input.hasAim = true;
    }

    // Class abilities
    if (bot.abilityCd <= 0) {
      if (bot.character === 'cleric' && bot.hp <= bot.maxHp - 3) {
        input.abilityPressed = true;
      } else if (bot.character === 'knight' && nearestEnemyDist < 120 && Math.abs(edy) < 55) {
        input.abilityPressed = true;
        input.aimX = nearestEnemy.x;
        input.aimY = nearestEnemy.y;
        input.hasAim = true;
      } else if (bot.character === 'merchant' && bot.blocks >= 8 && bot.shards < RUNE_SPIN_COST) {
        input.abilityPressed = true;
      } else if (bot.character === 'scout' && (criticalVoid || (nearestEnemyDist < 170 && Math.random() < 0.04))) {
        input.abilityPressed = true;
        input.aimX = criticalVoid ? bot.x : nearestEnemy.x;
        input.aimY = criticalVoid ? bot.y - 120 : nearestEnemy.y;
        input.hasAim = true;
      }
    }

    // Punch adjacent crystal blocks to harvest shards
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
    void edx;
  }

  return input;
}
