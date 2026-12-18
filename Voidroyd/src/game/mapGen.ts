import type { BlockTile, BlockType, GameState, RuneShrine } from './types.ts';
import { TILE_SIZE } from './constants.ts';

export function blockKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

function makeBlock(gx: number, gy: number, type: BlockType): BlockTile {
  const maxHp =
    type === 'stone'
      ? 8
      : type === 'grass'
        ? 5
        : type === 'crystal'
          ? 3
          : type === 'wood'
            ? 4
            : 4;
  return {
    key: blockKey(gx, gy),
    gx,
    gy,
    type,
    hp: maxHp,
    maxHp,
  };
}

function stampIsland(
  blocks: Record<string, BlockTile>,
  shrines: RuneShrine[],
  centerGx: number,
  topGy: number,
  halfWidth: number,
  options: {
    hasShrine?: boolean;
    crystalCount?: number;
    shrineIdPrefix: string;
  }
): void {
  // Top grass surface
  for (let gx = centerGx - halfWidth; gx <= centerGx + halfWidth; gx++) {
    blocks[blockKey(gx, topGy)] = makeBlock(gx, topGy, 'grass');
  }
  // Tapered low-poly stone underside
  if (halfWidth >= 2) {
    for (let gx = centerGx - (halfWidth - 1); gx <= centerGx + (halfWidth - 1); gx++) {
      blocks[blockKey(gx, topGy + 1)] = makeBlock(gx, topGy + 1, 'stone');
    }
  }
  if (halfWidth >= 3) {
    blocks[blockKey(centerGx, topGy + 2)] = makeBlock(centerGx, topGy + 2, 'stone');
  }

  // Optional crystal resource blocks sitting on the island
  const crystals = options.crystalCount ?? 0;
  for (let i = 0; i < crystals; i++) {
    const offset = i === 0 ? -halfWidth + 1 : halfWidth - 1;
    const gx = centerGx + offset;
    const gy = topGy - 1;
    if (!blocks[blockKey(gx, gy)]) {
      blocks[blockKey(gx, gy)] = makeBlock(gx, gy, 'crystal');
    }
  }

  // Optional Rune Shrine in center of island
  if (options.hasShrine) {
    shrines.push({
      id: `${options.shrineIdPrefix}_${centerGx}_${topGy}`,
      x: centerGx * TILE_SIZE + TILE_SIZE / 2,
      y: topGy * TILE_SIZE,
      cooldown: 0,
      spinsUsed: 0,
      maxSpins: 3,
    });
  }
}

export function buildInitialArena(rng: () => number = Math.random): {
  blocks: Record<string, BlockTile>;
  shrines: RuneShrine[];
  highestIslandY: number;
} {
  const blocks: Record<string, BlockTile> = {};
  const shrines: RuneShrine[] = [];

  // Bigger central starting arena (9 blocks wide at gy = 4 -> y = 128)
  stampIsland(blocks, shrines, 0, 4, 4, {
    hasShrine: false,
    crystalCount: 0,
    shrineIdPrefix: 'center',
  });

  // Inner outer islands with varied distances & heights
  const leftInnerGx = -10 - Math.floor(rng() * 4);
  const rightInnerGx = 10 + Math.floor(rng() * 4);
  stampIsland(blocks, shrines, leftInnerGx, 2 - Math.floor(rng() * 2), 2, {
    hasShrine: true,
    crystalCount: 1,
    shrineIdPrefix: 'outer_l1',
  });
  stampIsland(blocks, shrines, rightInnerGx, 1 + Math.floor(rng() * 2), 2, {
    hasShrine: true,
    crystalCount: 1,
    shrineIdPrefix: 'outer_r1',
  });

  // Far outer islands with wider & more varied gaps
  const leftFarGx = -18 - Math.floor(rng() * 5);
  const rightFarGx = 18 + Math.floor(rng() * 5);
  stampIsland(blocks, shrines, leftFarGx, -2 - Math.floor(rng() * 2), 3, {
    hasShrine: true,
    crystalCount: 2,
    shrineIdPrefix: 'outer_l2',
  });
  stampIsland(blocks, shrines, rightFarGx, -1 - Math.floor(rng() * 3), 3, {
    hasShrine: true,
    crystalCount: 2,
    shrineIdPrefix: 'outer_r2',
  });

  // Upper mid bridge island with slight horizontal variance
  const midGx = Math.floor((rng() - 0.5) * 6);
  stampIsland(blocks, shrines, midGx, -6, 2 + (rng() > 0.5 ? 1 : 0), {
    hasShrine: true,
    crystalCount: 2,
    shrineIdPrefix: 'upper_mid',
  });

  return {
    blocks,
    shrines,
    highestIslandY: -6 * TILE_SIZE,
  };
}

export function buildTutorialArena(): {
  blocks: Record<string, BlockTile>;
  shrines: RuneShrine[];
  highestIslandY: number;
} {
  const blocks: Record<string, BlockTile> = {};
  const shrines: RuneShrine[] = [];

  // Bigger center starting arena
  stampIsland(blocks, shrines, 0, 4, 3, {
    hasShrine: false,
    crystalCount: 0,
    shrineIdPrefix: 'tut_center',
  });

  // Right outer island with crystals and an unlimited practice Rune Shrine
  stampIsland(blocks, shrines, 10, 3, 3, {
    hasShrine: true,
    crystalCount: 2,
    shrineIdPrefix: 'tut_right',
  });

  // Left practice island with crystals for target dummy
  stampIsland(blocks, shrines, -10, 3, 3, {
    hasShrine: false,
    crystalCount: 2,
    shrineIdPrefix: 'tut_left',
  });

  // Elevated upper island for pillaring & extra shrine practice
  stampIsland(blocks, shrines, 0, -2, 2, {
    hasShrine: true,
    crystalCount: 2,
    shrineIdPrefix: 'tut_upper',
  });

  for (const s of shrines) {
    s.maxSpins = 99;
  }

  return {
    blocks,
    shrines,
    highestIslandY: -2 * TILE_SIZE,
  };
}

export function generateHigherIslandsIfNeeded(
  state: GameState,
  targetTopY: number,
  rng: () => number = Math.random
): void {
  // Always keep islands generated above the ceiling with varied gaps between islands
  while (state.highestIslandY > targetTopY) {
    const verticalGap = 175 + Math.floor(rng() * 125);
    const nextY = state.highestIslandY - verticalGap;
    const gy = Math.round(nextY / TILE_SIZE);

    const tierCount = 2 + (rng() > 0.42 ? 1 : 0);
    const usedCenterX: number[] = [];

    for (let i = 0; i < tierCount; i++) {
      let centerGx = 0;
      if (tierCount === 2) {
        centerGx = i === 0 ? -19 + Math.floor(rng() * 13) : 6 + Math.floor(rng() * 14);
      } else {
        const lanes = [-22, -4, 13];
        centerGx = lanes[i] + Math.floor(rng() * 8);
      }

      // Ensure islands don't overlap while allowing varied gaps (tight hops to wide bridges)
      if (usedCenterX.some((prev) => Math.abs(prev - centerGx) < 8)) {
        continue;
      }
      usedCenterX.push(centerGx);

      const halfWidth = 2 + (rng() > 0.65 ? 1 : 0);
      const offsetGy = gy + Math.floor((rng() - 0.5) * 4);
      stampIsland(state.blocks, state.shrines, centerGx, offsetGy, halfWidth, {
        hasShrine: i === 0 || rng() > 0.35,
        crystalCount: 1 + (rng() > 0.45 ? 1 : 0),
        shrineIdPrefix: `tier_${Math.abs(offsetGy)}_${i}`,
      });
    }

    state.highestIslandY = gy * TILE_SIZE;
  }
}
