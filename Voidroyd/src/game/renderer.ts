import type {
  BlockTile,
  GameState,
  PlayerInput,
  PlayerState,
} from './types.ts';
import {
  BOMB_GRAVITY_FACTOR,
  BUILD_REACH,
  GRAVITY,
  MAX_FALL_SPEED,
  PUNCH_RANGE,
  RUNE_SPIN_COST,
  TILE_SIZE,
} from './constants.ts';
import { computeBombLaunch, getBuildPreviewTile, isPvpProtected } from './engine.ts';
import { blockKey } from './mapGen.ts';
import { countRune, RUNES } from './runes.ts';
import { soundEngine } from '../lib/audio.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ttl: number;
  maxTtl: number;
  rot: number;
  vrot: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
}

interface ShockRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface RenderFx {
  camX: number;
  camY: number;
  shake: number;
  lastEventSeq: number;
  particles: Particle[];
  texts: FloatingText[];
  rings: ShockRing[];
  time: number;
}

export function createRenderFx(): RenderFx {
  return {
    camX: 0,
    camY: 40,
    shake: 0,
    lastEventSeq: 0,
    particles: [],
    texts: [],
    rings: [],
    time: 0,
  };
}

function spawnBurst(
  fx: RenderFx,
  x: number,
  y: number,
  color: string,
  count: number,
  speed: number,
  size = 5
): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const s = speed * (0.45 + Math.random() * 0.65);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 50,
      size: size * (0.7 + Math.random() * 0.6),
      color,
      ttl: 0.45 + Math.random() * 0.25,
      maxTtl: 0.7,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
    });
  }
}

export function consumeStateEvents(fx: RenderFx, state: GameState): void {
  for (const ev of state.events) {
    if (ev.seq <= fx.lastEventSeq) continue;
    fx.lastEventSeq = ev.seq;

    soundEngine.playEvent(ev.type);

    if (ev.type === 'punch') {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#F59E0B', 7, 170, 5);
      fx.rings.push({
        x: ev.x,
        y: ev.y,
        maxRadius: 40,
        color: ev.color || '#FDE68A',
        ttl: 0.18,
        maxTtl: 0.18,
      });
      fx.shake = Math.max(fx.shake, 3);
    } else if (ev.type === 'shard_throw') {
      spawnBurst(fx, ev.x, ev.y, '#00E5FF', 12, 230, 6);
      fx.rings.push({
        x: ev.x,
        y: ev.y,
        maxRadius: 56,
        color: '#00E5FF',
        ttl: 0.25,
        maxTtl: 0.25,
      });
    } else if (ev.type === 'void_bounce') {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#A855F7', 16, 260, 6);
      fx.rings.push({
        x: ev.x,
        y: ev.y,
        maxRadius: 82,
        color: ev.color || '#A855F7',
        ttl: 0.34,
        maxTtl: 0.34,
      });
      fx.shake = Math.max(fx.shake, 6);
    } else if (ev.type === 'block_place') {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#94A3B8', 5, 85, 4);
    } else if (ev.type === 'block_break') {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#94A3B8', 10, 190, 6);
      fx.shake = Math.max(fx.shake, 2.5);
    } else if (ev.type === 'bomb_explode') {
      spawnBurst(fx, ev.x, ev.y, '#F97316', 20, 320, 8);
      spawnBurst(fx, ev.x, ev.y, '#FDE047', 10, 220, 6);
      fx.rings.push({
        x: ev.x,
        y: ev.y,
        maxRadius: 96,
        color: '#FB923C',
        ttl: 0.28,
        maxTtl: 0.28,
      });
      fx.shake = Math.max(fx.shake, 9);
    } else if (
      ev.type === 'heal' ||
      ev.type === 'pickup' ||
      ev.type === 'rune_spin' ||
      ev.type === 'revive'
    ) {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#34D399', ev.type === 'rune_spin' ? 16 : 9, 170, 5);
      if (ev.type === 'rune_spin' || ev.type === 'revive') {
        fx.rings.push({
          x: ev.x,
          y: ev.y,
          maxRadius: 72,
          color: ev.color || '#22D3EE',
          ttl: 0.36,
          maxTtl: 0.36,
        });
      }
    } else if (ev.type === 'jump' || ev.type === 'dash') {
      spawnBurst(fx, ev.x, ev.y, ev.color || '#E2E8F0', 6, 110, 4);
    } else if (ev.type === 'ko') {
      spawnBurst(fx, ev.x, ev.y, '#EF4444', 22, 340, 7);
      fx.shake = Math.max(fx.shake, 10);
    }

    if (ev.text) {
      fx.texts.push({
        x: ev.x,
        y: ev.y - 18,
        vy: -42,
        text: ev.text,
        color: ev.color || '#F8FAFC',
        ttl: 1.35,
        maxTtl: 1.35,
      });
    }
  }
}

export function stepRenderFx(fx: RenderFx, dt: number): void {
  fx.time += dt;
  fx.shake = Math.max(0, fx.shake - dt * 28);

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.ttl -= dt;
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    if (p.ttl <= 0) fx.particles.splice(i, 1);
  }

  for (let i = fx.texts.length - 1; i >= 0; i--) {
    const t = fx.texts[i];
    t.ttl -= dt;
    t.y += t.vy * dt;
    if (t.ttl <= 0) fx.texts.splice(i, 1);
  }

  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const r = fx.rings[i];
    r.ttl -= dt;
    if (r.ttl <= 0) fx.rings.splice(i, 1);
  }
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fill: string,
  stroke?: string,
  lineWidth = 1.5
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawFacetedBlock(ctx: CanvasRenderingContext2D, tile: BlockTile): void {
  const x = tile.gx * TILE_SIZE;
  const y = tile.gy * TILE_SIZE;
  const s = TILE_SIZE;

  let light = '#94A3B8';
  let dark = '#64748B';
  let topCap: string | null = null;

  if (tile.type === 'grass') {
    light = '#927256';
    dark = '#6D523C';
    topCap = '#22C55E';
  } else if (tile.type === 'stone') {
    light = '#64748B';
    dark = '#475569';
  } else if (tile.type === 'wood') {
    light = '#B47B48';
    dark = '#8C5B32';
  } else if (tile.type === 'crystal') {
    light = '#22D3EE';
    dark = '#0891B2';
  } else if (tile.type === 'player_block') {
    light = '#CBD5E1';
    dark = '#94A3B8';
    topCap = tile.color || '#F59E0B';
  }

  drawPolygon(
    ctx,
    [
      [x, y],
      [x + s, y],
      [x, y + s],
    ],
    light
  );
  drawPolygon(
    ctx,
    [
      [x + s, y],
      [x + s, y + s],
      [x, y + s],
    ],
    dark
  );

  if (topCap) {
    drawPolygon(
      ctx,
      [
        [x, y],
        [x + s, y],
        [x + s, y + 7],
        [x, y + 9],
      ],
      topCap
    );
  }

  if (tile.type === 'crystal') {
    drawPolygon(
      ctx,
      [
        [x + s * 0.5, y + 4],
        [x + s - 5, y + s * 0.5],
        [x + s * 0.5, y + s - 4],
        [x + 5, y + s * 0.5],
      ],
      '#A5F3FC'
    );
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);

  const ratio = tile.hp / Math.max(1, tile.maxHp);
  if (ratio < 0.85) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 5);
    ctx.lineTo(x + 15, y + 16);
    ctx.lineTo(x + 11, y + 26);
    if (ratio <= 0.45) {
      ctx.moveTo(x + 25, y + 7);
      ctx.lineTo(x + 15, y + 16);
      ctx.lineTo(x + 26, y + 24);
    }
    ctx.stroke();
  }
}

function drawLowPolyPlayer(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  p: PlayerState,
  isLocal: boolean,
  time: number
): void {
  if (!p.alive) return;

  // Invisible Scout is completely hidden to enemies
  const isInvisible = p.invisTimer > 0;
  if (isInvisible && !isLocal) {
    return;
  }

  // Draw punch reach arc animation when swinging
  if (p.punchAnim > 0) {
    const hasTempest = countRune(p.runes, 'tempest_fist') > 0;
    const reach = hasTempest ? PUNCH_RANGE + 32 : PUNCH_RANGE;
    const ang = Math.atan2(p.punchAimY, p.punchAimX);
    const prog = 1 - p.punchAnim / 0.22;
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, (1 - prog) * 0.75);
    ctx.strokeStyle = hasTempest ? '#00E5FF' : p.knightBuffTimer > 0 ? '#60A5FA' : '#FFB000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, reach - 4, ang - 0.72, ang + 0.72);
    ctx.stroke();
    ctx.fillStyle = hasTempest
      ? 'rgba(0, 229, 255, 0.14)'
      : p.knightBuffTimer > 0
        ? 'rgba(96, 165, 250, 0.16)'
        : 'rgba(255, 176, 0, 0.14)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, reach, ang - 0.72, ang + 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // PvP 5s Grace protective halo
  if (isPvpProtected(state)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Cleric 5s Invulnerability Sanctuary Ward Dome
  if (p.invulnTimer > 0) {
    ctx.save();
    const pulse = 28 + Math.sin(time * 9) * 2.5;
    ctx.fillStyle = 'rgba(255, 176, 0, 0.18)';
    ctx.strokeStyle = '#FFB000';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 2, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Knight 7s Iron Surge Knockback Aura
  if (p.knightBuffTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Local Scout Stealth Ring so the Scout clearly sees themselves while hidden
  if (isInvisible && isLocal) {
    ctx.save();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  if (isInvisible) {
    ctx.globalAlpha = 0.82;
  }
  ctx.translate(p.x, p.y);

  const bob = p.onGround && Math.abs(p.vx) > 20 ? Math.sin(time * 16) * 2 : 0;
  const scaleY = p.onGround ? 1 : p.vy < 0 ? 1.07 : 0.94;
  const scaleX = 1 / scaleY;
  ctx.scale(p.facing * scaleX, scaleY);

  const flash = p.hitFlash > 0;
  const outline = '#0B0D14';

  // Flowing cloak / scarf behind torso
  if (p.character === 'scout' || p.character === 'merchant' || p.character === 'cleric') {
    const wave = Math.sin(time * 10 + p.x * 0.05) * 3.2;
    const capeColor =
      p.character === 'scout'
        ? '#991B1B'
        : p.character === 'merchant'
          ? '#047857'
          : '#E2E8F0';
    drawPolygon(
      ctx,
      [
        [-5, -9 + bob],
        [-19, 10 + wave],
        [-12, 14 + wave * 0.4],
        [-6, 12],
      ],
      flash ? '#FFFFFF' : capeColor,
      outline,
      1.5
    );
  }

  // Articulated Legs & Boots
  const stride = p.onGround && Math.abs(p.vx) > 20 ? Math.sin(time * 16) * 5.5 : 0;
  drawPolygon(
    ctx,
    [
      [-7, 8],
      [-1, 8],
      [-2 + stride, 19],
      [-8 + stride, 19],
    ],
    flash ? '#FFFFFF' : '#334155',
    outline,
    1.4
  );
  drawPolygon(
    ctx,
    [
      [1, 8],
      [7, 8],
      [8 - stride, 19],
      [2 - stride, 19],
    ],
    flash ? '#FFFFFF' : '#1E293B',
    outline,
    1.4
  );
  // Boot accent cuffs
  const bootColor =
    p.character === 'scout'
      ? '#EF4444'
      : p.character === 'knight'
        ? '#64748B'
        : p.character === 'merchant'
          ? '#78350F'
          : '#475569';
  ctx.fillStyle = flash ? '#FFFFFF' : bootColor;
  ctx.fillRect(-8 + stride, 15, 6, 4);
  ctx.fillRect(2 - stride, 15, 6, 4);

  // Back Arm / Class Gear
  if (p.character === 'cleric') {
    // Golden Sun Mace held at side
    drawPolygon(
      ctx,
      [
        [-12, -16 + bob],
        [-9, -16 + bob],
        [-9, 8 + bob],
        [-12, 8 + bob],
      ],
      '#94A3B8',
      outline,
      1.2
    );
    drawPolygon(
      ctx,
      [
        [-14, -22 + bob],
        [-7, -22 + bob],
        [-7, -15 + bob],
        [-14, -15 + bob],
      ],
      '#FFB000',
      outline,
      1.3
    );
  } else if (p.character === 'knight') {
    // Broadsword on back/hip
    drawPolygon(
      ctx,
      [
        [-14, -18 + bob],
        [-10, -21 + bob],
        [-6, -4 + bob],
        [-10, -2 + bob],
      ],
      '#E2E8F0',
      outline,
      1.3
    );
  }

  // Faceted Torso with Shoulder Trim
  drawPolygon(
    ctx,
    [
      [-10, -9 + bob],
      [10, -9 + bob],
      [8, 10 + bob],
      [-8, 10 + bob],
    ],
    flash ? '#FFFFFF' : p.color,
    outline,
    1.7
  );
  // Shadow facet
  drawPolygon(
    ctx,
    [
      [0, -9 + bob],
      [10, -9 + bob],
      [8, 10 + bob],
      [0, 10 + bob],
    ],
    flash ? '#FFFFFF' : 'rgba(11, 13, 20, 0.18)'
  );

  // Chest / Belt Crest
  drawPolygon(
    ctx,
    [
      [-8, 0 + bob],
      [8, 0 + bob],
      [7, 5 + bob],
      [-7, 5 + bob],
    ],
    flash ? '#FFFFFF' : p.accentColor,
    outline,
    1.0
  );

  // Head / Helm / Hood
  drawPolygon(
    ctx,
    [
      [-8, -22 + bob],
      [8, -22 + bob],
      [9, -10 + bob],
      [-9, -10 + bob],
    ],
    flash ? '#FFFFFF' : p.character === 'knight' ? '#60A5FA' : '#FDE68A',
    outline,
    1.7
  );

  // Eyes for unmasked classes
  if (p.character !== 'knight') {
    ctx.fillStyle = outline;
    ctx.fillRect(1, -17 + bob, 2.5, 3);
    ctx.fillRect(5, -17 + bob, 2.5, 3);
  }

  if (p.character === 'cleric') {
    // Cleric hood trim + floating golden halo
    drawPolygon(
      ctx,
      [
        [-9, -22 + bob],
        [9, -22 + bob],
        [8, -18 + bob],
        [-9, -18 + bob],
      ],
      '#E2E8F0',
      outline,
      1.2
    );
    ctx.strokeStyle = '#FFB000';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -28 + bob, 10, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.character === 'knight') {
    // Cyan crest + glowing visor + kite shield
    drawPolygon(
      ctx,
      [
        [-4, -29 + bob],
        [5, -29 + bob],
        [3, -22 + bob],
        [-2, -22 + bob],
      ],
      '#00E5FF',
      outline,
      1.3
    );
    ctx.fillStyle = outline;
    ctx.fillRect(0, -18 + bob, 8, 3.5);
    ctx.fillStyle = '#00E5FF';
    ctx.fillRect(3, -17 + bob, 4, 1.5);

    // Kite Shield
    drawPolygon(
      ctx,
      [
        [-14, -7 + bob],
        [-5, -7 + bob],
        [-5, 6 + bob],
        [-9.5, 11 + bob],
        [-14, 6 + bob],
      ],
      '#93C5FD',
      outline,
      1.5
    );
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(-12, -4 + bob, 5, 8);
  } else if (p.character === 'merchant') {
    // Feathered Emerald Cap + Brass Cyan Goggles
    drawPolygon(
      ctx,
      [
        [-11, -19 + bob],
        [11, -19 + bob],
        [9, -25 + bob],
        [-9, -25 + bob],
      ],
      '#10B981',
      outline,
      1.4
    );
    ctx.fillStyle = '#B45309';
    ctx.fillRect(-5, -19 + bob, 13, 4);
    ctx.fillStyle = '#00E5FF';
    ctx.fillRect(2, -19 + bob, 5, 3);
  } else if (p.character === 'scout') {
    // Crimson Cowl + White Plume
    drawPolygon(
      ctx,
      [
        [-10, -10 + bob],
        [-9, -23 + bob],
        [8, -22 + bob],
        [10, -17 + bob],
        [-1, -16 + bob],
      ],
      '#DC2626',
      outline,
      1.4
    );
    drawPolygon(
      ctx,
      [
        [-6, -23 + bob],
        [-15, -29 + bob],
        [-9, -19 + bob],
      ],
      '#F8FAFC',
      outline,
      1.2
    );
  }

  // Front Punching Arm / Gauntlet
  const punchOffset = p.punchAnim > 0 ? Math.sin((p.punchAnim / 0.22) * Math.PI) * 20 : 0;
  drawPolygon(
    ctx,
    [
      [4 + punchOffset, -5 + bob],
      [15 + punchOffset, -5 + bob],
      [15 + punchOffset, 2 + bob],
      [4 + punchOffset, 2 + bob],
    ],
    flash ? '#FFFFFF' : p.accentColor,
    outline,
    1.5
  );

  ctx.restore();

  // Overhead Nameplate & Clearer HP Bar (unflipped)
  ctx.save();
  if (isInvisible) {
    ctx.globalAlpha = 0.92;
  }
  ctx.translate(p.x, p.y - 40);

  if (isLocal) {
    drawPolygon(
      ctx,
      [
        [-5, -20],
        [5, -20],
        [0, -14],
      ],
      '#FFB000'
    );
  }

  // Active status text above name
  if (p.invulnTimer > 0) {
    ctx.font = '700 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFB000';
    ctx.fillText(`SANCTUARY ${p.invulnTimer.toFixed(1)}s`, 0, -24);
  } else if (p.knightBuffTimer > 0) {
    ctx.font = '700 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#60A5FA';
    ctx.fillText(`IRON SURGE ${p.knightBuffTimer.toFixed(1)}s`, 0, -24);
  } else if (p.invisTimer > 0) {
    ctx.font = '700 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00E5FF';
    ctx.fillText(`INVIS ${p.invisTimer.toFixed(1)}s (HIDDEN)`, 0, -24);
  }

  // Bomb throw charge meter above player
  if (p.bombCharging) {
    const c = Math.max(0, Math.min(1, p.bombCharge));
    const cbW = 62;
    const cbH = 8;
    const isMax = c >= 0.98;
    const barColor = isMax ? '#FF3D5A' : c > 0.55 ? '#FB923C' : '#FFB000';
    ctx.font = '700 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(11, 13, 20, 0.9)';
    ctx.fillRect(-cbW / 2 - 4, -49, cbW + 8, 25);
    ctx.strokeStyle = barColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-cbW / 2 - 4, -49, cbW + 8, 25);
    ctx.fillStyle = barColor;
    ctx.fillText(isMax ? 'MAX 100%!' : `POWER ${Math.round(c * 100)}%`, 0, -39);
    ctx.fillStyle = '#1E2638';
    ctx.fillRect(-cbW / 2, -35, cbW, cbH);
    ctx.fillStyle = barColor;
    ctx.fillRect(-cbW / 2, -35, cbW * Math.max(0.08, c), cbH);
  }

  ctx.font = '700 11px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(11, 13, 20, 0.88)';
  const hpLabel = Number.isInteger(p.hp) ? `${p.hp}` : p.hp.toFixed(1);
  const labelText = `${p.name} ${hpLabel}`;
  const nameW = Math.max(54, ctx.measureText(labelText).width + 12);
  ctx.fillRect(-nameW / 2, -13, nameW, 15);
  ctx.fillStyle = isLocal ? '#FFB000' : '#F4F1DE';
  ctx.fillText(labelText, 0, -2);

  // Crisp HP Bar
  const barW = 48;
  const barH = 6;
  ctx.fillStyle = '#0B0D14';
  ctx.fillRect(-barW / 2 - 1, 4, barW + 2, barH + 2);
  const ratio = Math.max(0, Math.min(1, p.hp / p.maxHp));
  ctx.fillStyle = ratio > 0.45 ? '#00E676' : ratio > 0.22 ? '#FFB000' : '#FF3D5A';
  ctx.fillRect(-barW / 2, 5, barW * ratio, barH);

  // Armor pips or Cleric Void Grace indicator
  if (p.armor > 0) {
    for (let i = 0; i < Math.min(Math.ceil(p.armor), 6); i++) {
      ctx.fillStyle = '#00E5FF';
      ctx.fillRect(-barW / 2 + i * 8, 13, 6, 3);
    }
  } else if (p.character === 'cleric' && p.voidTouches === 0) {
    ctx.fillStyle = '#FFB000';
    ctx.fillRect(-barW / 2, 13, 14, 3);
  }

  if (p.activeSpin) {
    const def = RUNES[p.activeSpin.runeId];
    ctx.font = '700 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = def.color;
    ctx.fillText(`+ ${def.name}`, 0, -34);
  }

  ctx.restore();
}

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: GameState,
  localPlayerId: string,
  localInput: PlayerInput,
  fx: RenderFx,
  localChargeOverride?: { charging: boolean; charge: number }
): void {
  const localPlayer = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];

  // Smooth camera tracking clamped to shared vertical arena band
  if (localPlayer) {
    let targetX = localPlayer.x;
    let targetY = localPlayer.y - 30;
    if (!localPlayer.alive) {
      const alive = state.players.find((p) => p.alive);
      if (alive) {
        targetX = alive.x;
        targetY = alive.y - 30;
      }
    }
    const minCamY = state.ceilingY + Math.min(height * 0.36, 220);
    const maxCamY = state.voidY - Math.min(height * 0.22, 130);
    if (minCamY < maxCamY) {
      targetY = Math.max(minCamY, Math.min(maxCamY, targetY));
    }
    fx.camX += (targetX - fx.camX) * 0.14;
    fx.camY += (targetY - fx.camY) * 0.14;
  }

  const shakeX = fx.shake > 0.2 ? (Math.random() - 0.5) * fx.shake * 2 : 0;
  const shakeY = fx.shake > 0.2 ? (Math.random() - 0.5) * fx.shake * 2 : 0;

  // Sky gradient shifts slightly cooler with altitude
  const altFactor = Math.max(0, Math.min(1, -fx.camY / 1600));
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, altFactor > 0.5 ? '#0B0D14' : '#0E1729');
  skyGrad.addColorStop(0.6, altFactor > 0.5 ? '#161E33' : '#18375A');
  skyGrad.addColorStop(1, '#255582');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Parallax low-poly clouds & distant sky monoliths
  const px1 = -fx.camX * 0.16;
  const py1 = -fx.camY * 0.12;
  for (let i = -3; i <= 3; i++) {
    const cx = width * 0.5 + i * 360 + (px1 % 360);
    const cy = height * 0.35 + ((i * 97) % 180) + (py1 % 220);
    drawPolygon(
      ctx,
      [
        [cx - 75, cy + 16],
        [cx - 35, cy - 18],
        [cx + 15, cy - 26],
        [cx + 72, cy + 6],
        [cx + 30, cy + 20],
      ],
      'rgba(226, 232, 240, 0.09)'
    );
    drawPolygon(
      ctx,
      [
        [cx - 50, cy + 120],
        [cx, cy + 95],
        [cx + 42, cy + 122],
        [cx + 4, cy + 210],
      ],
      'rgba(15, 23, 42, 0.18)'
    );
  }

  // World Transform
  ctx.save();
  ctx.translate(width / 2 - fx.camX + shakeX, height / 2 - fx.camY + shakeY);

  // Draw Rune Shrines
  for (const shrine of state.shrines) {
    if (shrine.y > state.voidY + 120) continue;
    const depleted = shrine.spinsUsed >= shrine.maxSpins;
    const ready = !depleted && shrine.cooldown <= 0;

    drawPolygon(
      ctx,
      [
        [shrine.x - 16, shrine.y],
        [shrine.x + 16, shrine.y],
        [shrine.x + 11, shrine.y - 12],
        [shrine.x - 11, shrine.y - 12],
      ],
      '#334155',
      '#0F172A',
      1.5
    );

    const floatY = shrine.y - 32 + Math.sin(fx.time * 3.4 + shrine.x) * 4;
    const crystalColor = depleted ? '#475569' : ready ? '#22D3EE' : '#94A3B8';
    drawPolygon(
      ctx,
      [
        [shrine.x, floatY - 14],
        [shrine.x + 11, floatY],
        [shrine.x, floatY + 14],
        [shrine.x - 11, floatY],
      ],
      crystalColor,
      '#0F172A',
      1.5
    );
    if (ready) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(shrine.x, floatY, 19 + Math.sin(fx.time * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (localPlayer && localPlayer.alive && !depleted) {
      const dist = Math.hypot(shrine.x - localPlayer.x, shrine.y - 16 - localPlayer.y);
      if (dist <= 78) {
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        const hasEnough = localPlayer.shards >= RUNE_SPIN_COST && ready;
        const label = !ready
          ? `Recharging ${shrine.cooldown.toFixed(1)}s`
          : hasEnough
            ? `Spin Rune (${RUNE_SPIN_COST} Shards)`
            : `Need ${RUNE_SPIN_COST} Shards`;
        const w = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(11, 13, 20, 0.9)';
        ctx.fillRect(shrine.x - w / 2, floatY - 38, w, 18);
        ctx.strokeStyle = hasEnough ? '#00E5FF' : '#475569';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(shrine.x - w / 2, floatY - 38, w, 18);
        ctx.fillStyle = hasEnough ? '#00E5FF' : '#CBD5E1';
        ctx.fillText(label, shrine.x, floatY - 25);
      }
    }
  }

  // Draw Blocks
  const minVisX = fx.camX - width / 2 - 96;
  const maxVisX = fx.camX + width / 2 + 96;
  const minVisY = fx.camY - height / 2 - 96;
  const maxVisY = fx.camY + height / 2 + 96;

  for (const key in state.blocks) {
    const tile = state.blocks[key];
    const wx = tile.gx * TILE_SIZE;
    const wy = tile.gy * TILE_SIZE;
    if (wx < minVisX || wx > maxVisX || wy < minVisY || wy > maxVisY) continue;
    drawFacetedBlock(ctx, tile);
  }

  // Visual Indicators for Local Player: Max Build Distance + Punch Range Visibility
  if (localPlayer && localPlayer.alive && state.phase === 'FIGHTING') {
    // 1. Punch Range Sector Indicator (matches jump height = 112px, or 144px w/ Tempest Fist)
    const hasTempest = countRune(localPlayer.runes, 'tempest_fist') > 0;
    const punchReach = hasTempest ? PUNCH_RANGE + 32 : PUNCH_RANGE;
    let aimDx = localPlayer.facing;
    let aimDy = -0.15;
    if (localInput.hasAim) {
      const dx = localInput.aimX - localPlayer.x;
      const dy = localInput.aimY - localPlayer.y;
      const len = Math.hypot(dx, dy);
      if (len > 4) {
        aimDx = dx / len;
        aimDy = dy / len;
      }
    } else if (localInput.up) {
      aimDx = localPlayer.facing * 0.7;
      aimDy = -0.7;
    }
    const aimAngle = Math.atan2(aimDy, aimDx);

    ctx.save();
    ctx.strokeStyle =
      localPlayer.punchCd <= 0 ? 'rgba(0, 229, 255, 0.38)' : 'rgba(148, 163, 184, 0.18)';
    ctx.fillStyle =
      localPlayer.punchCd <= 0 ? 'rgba(0, 229, 255, 0.05)' : 'rgba(148, 163, 184, 0.03)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(localPlayer.x, localPlayer.y);
    ctx.arc(localPlayer.x, localPlayer.y, punchReach, aimAngle - 0.65, aimAngle + 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. Maximum Building Distance Circle + Target Tile Preview
    if (localPlayer.blocks > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 176, 0, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(localPlayer.x, localPlayer.y, BUILD_REACH, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const preview = getBuildPreviewTile(state, localPlayer, localInput);
      const gx = preview.gx * TILE_SIZE;
      const gy = preview.gy * TILE_SIZE;
      const outOfRange =
        localInput.hasAim &&
        Math.hypot(localInput.aimX - localPlayer.x, localInput.aimY - localPlayer.y) > BUILD_REACH;

      ctx.save();
      ctx.fillStyle = preview.valid ? 'rgba(255, 176, 0, 0.24)' : 'rgba(255, 61, 90, 0.22)';
      ctx.strokeStyle = preview.valid ? '#FFB000' : '#FF3D5A';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(gx, gy, TILE_SIZE, TILE_SIZE);
      ctx.strokeRect(gx + 1, gy + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      if (outOfRange) {
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFB000';
        ctx.fillText('MAX RANGE', gx + TILE_SIZE / 2, gy - 6);
      }
      ctx.restore();
    }
    // 3. Charged Bomb Trajectory Preview (uses exact computeBombLaunch + block collision stop)
    const isChargingVisual = localChargeOverride?.charging || localPlayer.bombCharging;
    const visualCharge = localChargeOverride?.charging
      ? Math.max(localChargeOverride.charge, localPlayer.bombCharging ? localPlayer.bombCharge : 0)
      : localPlayer.bombCharge;
    if (isChargingVisual) {
      const charge = Math.max(0, Math.min(1, visualCharge));
      const launch = computeBombLaunch(localPlayer.vx, aimDx, aimDy, charge);
      let simX = localPlayer.x + aimDx * 14;
      let simY = localPlayer.y - 6;
      const simVx = launch.vx;
      let simVy = launch.vy;

      ctx.save();
      // Glowing held bomb preview at launch point
      const orbColor = charge >= 0.98 ? '#FF3D5A' : charge > 0.55 ? '#FB923C' : '#FFB000';
      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.arc(simX, simY, 5.5 + charge * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0B0D14';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // If PvP predicted charge started before server packet arrived, show floating meter too
      if (!localPlayer.bombCharging) {
        const cbW = 62;
        const isMax = charge >= 0.98;
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(11, 13, 20, 0.9)';
        ctx.fillRect(localPlayer.x - cbW / 2 - 4, localPlayer.y - 89, cbW + 8, 25);
        ctx.strokeStyle = orbColor;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(localPlayer.x - cbW / 2 - 4, localPlayer.y - 89, cbW + 8, 25);
        ctx.fillStyle = orbColor;
        ctx.fillText(isMax ? 'MAX 100%!' : `POWER ${Math.round(charge * 100)}%`, localPlayer.x, localPlayer.y - 79);
        ctx.fillStyle = '#1E2638';
        ctx.fillRect(localPlayer.x - cbW / 2, localPlayer.y - 75, cbW, 8);
        ctx.fillStyle = orbColor;
        ctx.fillRect(localPlayer.x - cbW / 2, localPlayer.y - 75, cbW * Math.max(0.08, charge), 8);
      }

      const maxSteps = 28;
      const tStep = 0.04;
      let hitBlock = false;
      for (let step = 0; step < maxSteps; step++) {
        simVy = Math.min(MAX_FALL_SPEED, simVy + GRAVITY * BOMB_GRAVITY_FACTOR * tStep);
        simX += simVx * tStep;
        simY += simVy * tStep;
        const gx = Math.floor(simX / TILE_SIZE);
        const gy = Math.floor(simY / TILE_SIZE);
        if (state.blocks[blockKey(gx, gy)]) {
          hitBlock = true;
          ctx.strokeStyle = orbColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(simX, simY, 8, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        ctx.fillStyle = charge >= 0.98 ? 'rgba(255, 61, 90, 0.9)' : charge > 0.55 ? 'rgba(251, 146, 60, 0.88)' : 'rgba(255, 176, 0, 0.86)';
        ctx.beginPath();
        ctx.arc(simX, simY, step === maxSteps - 1 ? 5.5 : 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!hitBlock) {
        ctx.strokeStyle = orbColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(simX, simY, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Draw Drops
  for (const d of state.drops) {
    const bob = Math.sin(fx.time * 6 + d.x) * 2.5;
    if (d.kind === 'shard') {
      drawPolygon(
        ctx,
        [
          [d.x, d.y - 8 + bob],
          [d.x + 7, d.y + bob],
          [d.x, d.y + 8 + bob],
          [d.x - 7, d.y + bob],
        ],
        '#22D3EE',
        '#0F172A',
        1.2
      );
    } else if (d.kind === 'block') {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(d.x - 6, d.y - 6 + bob, 12, 12);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(d.x - 6, d.y - 6 + bob, 12, 12);
    } else {
      drawPolygon(
        ctx,
        [
          [d.x, d.y + 7 + bob],
          [d.x - 7, d.y - 2 + bob],
          [d.x - 3, d.y - 7 + bob],
          [d.x, d.y - 3 + bob],
          [d.x + 3, d.y - 7 + bob],
          [d.x + 7, d.y - 2 + bob],
        ],
        '#FB7185',
        '#0F172A',
        1.2
      );
    }
  }

  // Draw Shard Projectiles (Merchant - bright glowing spearhead + wake for all players)
  for (const pr of state.projectiles) {
    const angle = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(angle);

    // Motion wake trail
    ctx.fillStyle = 'rgba(0, 229, 255, 0.28)';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-28, -7);
    ctx.lineTo(-28, 7);
    ctx.closePath();
    ctx.fill();

    // Outer glow aura
    ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    // Faceted crystal spear
    drawPolygon(
      ctx,
      [
        [15, 0],
        [0, -8],
        [-12, 0],
        [0, 8],
      ],
      '#00E5FF',
      '#FFB000',
      2.0
    );
    drawPolygon(
      ctx,
      [
        [9, 0],
        [0, -4],
        [-6, 0],
        [0, 4],
      ],
      '#FFFFFF'
    );
    ctx.restore();
  }

  // Draw Bombs
  for (const b of state.bombs) {
    const pulse = b.fuse < 0.45 && Math.floor(b.fuse * 20) % 2 === 0;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(fx.time * 7);
    drawPolygon(
      ctx,
      [
        [-8, -6],
        [0, -10],
        [8, -6],
        [10, 4],
        [4, 10],
        [-4, 10],
        [-10, 4],
      ],
      pulse ? '#EF4444' : '#1E293B',
      '#F97316',
      1.8
    );
    ctx.restore();
    if (b.fuse < 0.5) {
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Draw Players
  for (const p of state.players) {
    drawLowPolyPlayer(ctx, state, p, p.id === localPlayerId, fx.time);
  }

  // Draw Shock Rings & Particles
  for (const r of fx.rings) {
    const progress = 1 - r.ttl / r.maxTtl;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3 * (1 - progress);
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 + r.maxRadius * progress, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const pt of fx.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.ttl / pt.maxTtl);
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    drawPolygon(
      ctx,
      [
        [0, -pt.size],
        [pt.size, pt.size],
        [-pt.size, pt.size * 0.7],
      ],
      pt.color
    );
    ctx.restore();
  }

  for (const t of fx.texts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, t.ttl / 0.45));
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0B0D14';
    ctx.fillText(t.text, t.x + 1, t.y + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }

  // Draw Rising Abyssal Void
  const voidLeft = fx.camX - width;
  const voidRight = fx.camX + width;
  const voidGrad = ctx.createLinearGradient(0, state.voidY - 70, 0, state.voidY + 180);
  voidGrad.addColorStop(0, 'rgba(139, 92, 246, 0)');
  voidGrad.addColorStop(
    0.32,
    state.voidActive ? 'rgba(124, 58, 237, 0.52)' : 'rgba(109, 40, 217, 0.25)'
  );
  voidGrad.addColorStop(0.45, '#4C1D95');
  voidGrad.addColorStop(1, '#090514');
  ctx.fillStyle = voidGrad;
  ctx.fillRect(voidLeft, state.voidY - 70, voidRight - voidLeft, height + 600);

  ctx.beginPath();
  ctx.moveTo(voidLeft, state.voidY + 40);
  const step = 44;
  const startX = Math.floor(voidLeft / step) * step;
  for (let vx = startX; vx <= voidRight; vx += step) {
    const spike = Math.sin(vx * 0.04 + fx.time * 4) * 10;
    ctx.lineTo(vx, state.voidY + spike);
    ctx.lineTo(vx + step * 0.5, state.voidY - 11 - spike * 0.6);
  }
  ctx.lineTo(voidRight, state.voidY + 40);
  ctx.closePath();
  ctx.fillStyle = state.voidActive ? 'rgba(139, 92, 246, 0.78)' : 'rgba(109, 40, 217, 0.4)';
  ctx.fill();

  // Draw Shared Camera Sky Ceiling Boundary
  if (state.mode !== 'tutorial') {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(voidLeft, state.ceilingY);
    ctx.lineTo(voidRight, state.ceilingY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(11, 13, 20, 0.65)';
    ctx.fillRect(voidLeft, state.ceilingY - 120, voidRight - voidLeft, 120);
    ctx.restore();
  }

  ctx.restore();

  // Bottom Void Proximity Vignette
  if (localPlayer && localPlayer.alive && state.voidY - localPlayer.y < 230) {
    const intensity = Math.max(
      0,
      Math.min(0.45, ((230 - (state.voidY - localPlayer.y)) / 230) * 0.45)
    );
    const vig = ctx.createLinearGradient(0, height - 120, 0, height);
    vig.addColorStop(0, 'rgba(124, 58, 237, 0)');
    vig.addColorStop(1, `rgba(124, 58, 237, ${intensity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, height - 120, width, 120);
  }
}
