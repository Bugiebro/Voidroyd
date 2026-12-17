import type {
  BlockTile,
  GameState,
  PlayerInput,
  PlayerState,
} from './types.ts';
import { RUNE_SPIN_COST, TILE_SIZE } from './constants.ts';
import { getBuildPreviewTile } from './engine.ts';
import { RUNES } from './runes.ts';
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
        maxRadius: 34,
        color: ev.color || '#FDE68A',
        ttl: 0.18,
        maxTtl: 0.18,
      });
      fx.shake = Math.max(fx.shake, 3);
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
    } else if (ev.type === 'heal' || ev.type === 'pickup' || ev.type === 'rune_spin' || ev.type === 'revive') {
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

  // Two-triangle low-poly face shading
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

  // Damage cracks
  if (tile.hp < tile.maxHp) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 5);
    ctx.lineTo(x + 15, y + 16);
    ctx.lineTo(x + 11, y + 26);
    if (tile.hp <= 1) {
      ctx.moveTo(x + 25, y + 7);
      ctx.lineTo(x + 15, y + 16);
      ctx.lineTo(x + 26, y + 24);
    }
    ctx.stroke();
  }
}

function drawLowPolyPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  isLocal: boolean,
  time: number
): void {
  if (!p.alive) return;

  ctx.save();
  ctx.translate(p.x, p.y);

  const bob = p.onGround && Math.abs(p.vx) > 20 ? Math.sin(time * 16) * 2 : 0;
  const scaleY = p.onGround ? 1 : p.vy < 0 ? 1.08 : 0.94;
  const scaleX = 1 / scaleY;
  ctx.scale(p.facing * scaleX, scaleY);

  const flash = p.hitFlash > 0;
  const outline = '#0F172A';

  // Cape / Cloak behind torso for Scout & Merchant & Cleric
  if (p.character === 'scout' || p.character === 'merchant') {
    const wave = Math.sin(time * 10 + p.x * 0.05) * 3;
    drawPolygon(
      ctx,
      [
        [-6, -8],
        [-18, 12 + wave],
        [-7, 14],
      ],
      flash ? '#FFFFFF' : p.character === 'scout' ? '#991B1B' : '#047857',
      outline,
      1.3
    );
  }

  // Legs
  const stride = p.onGround && Math.abs(p.vx) > 20 ? Math.sin(time * 16) * 5 : 0;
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
    1.2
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
    1.2
  );

  // Faceted Torso
  drawPolygon(
    ctx,
    [
      [-10, -8 + bob],
      [10, -8 + bob],
      [8, 10 + bob],
      [-8, 10 + bob],
    ],
    flash ? '#FFFFFF' : p.color,
    outline,
    1.5
  );
  // Torso shadow facet
  drawPolygon(
    ctx,
    [
      [0, -8 + bob],
      [10, -8 + bob],
      [8, 10 + bob],
      [0, 10 + bob],
    ],
    flash ? '#FFFFFF' : 'rgba(15, 23, 42, 0.16)'
  );

  // Class Chest/Belt Accent
  drawPolygon(
    ctx,
    [
      [-8, 1 + bob],
      [8, 1 + bob],
      [7, 6 + bob],
      [-7, 6 + bob],
    ],
    flash ? '#FFFFFF' : p.accentColor
  );

  // Faceted Head / Helm / Hood
  drawPolygon(
    ctx,
    [
      [-8, -21 + bob],
      [8, -21 + bob],
      [9, -10 + bob],
      [-9, -10 + bob],
    ],
    flash ? '#FFFFFF' : p.character === 'knight' ? '#60A5FA' : '#FDE68A',
    outline,
    1.5
  );

  if (p.character === 'cleric') {
    // Floating amber halo
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -27 + bob, 9, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.character === 'knight') {
    // Visor slit & crest
    drawPolygon(
      ctx,
      [
        [-3, -27 + bob],
        [4, -27 + bob],
        [2, -21 + bob],
        [-2, -21 + bob],
      ],
      '#1D4ED8',
      outline,
      1.2
    );
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(1, -17 + bob, 7, 3);
    // Broad Kite Shield on off-hand
    drawPolygon(
      ctx,
      [
        [-13, -6 + bob],
        [-5, -6 + bob],
        [-5, 6 + bob],
        [-9, 11 + bob],
        [-13, 6 + bob],
      ],
      '#93C5FD',
      outline,
      1.3
    );
  } else if (p.character === 'merchant') {
    // Brass goggles
    ctx.fillStyle = '#B45309';
    ctx.fillRect(-6, -19 + bob, 14, 4);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(2, -19 + bob, 5, 3);
  } else if (p.character === 'scout') {
    // Crimson hood + feather
    drawPolygon(
      ctx,
      [
        [-10, -10 + bob],
        [-8, -23 + bob],
        [8, -22 + bob],
        [10, -16 + bob],
        [-2, -15 + bob],
      ],
      '#DC2626',
      outline,
      1.3
    );
    drawPolygon(
      ctx,
      [
        [-6, -22 + bob],
        [-14, -28 + bob],
        [-9, -19 + bob],
      ],
      '#F8FAFC',
      outline,
      1
    );
  }

  // Punching arm
  const punchOffset = p.punchAnim > 0 ? Math.sin((p.punchAnim / 0.2) * Math.PI) * 18 : 0;
  drawPolygon(
    ctx,
    [
      [4 + punchOffset, -5 + bob],
      [14 + punchOffset, -5 + bob],
      [14 + punchOffset, 2 + bob],
      [4 + punchOffset, 2 + bob],
    ],
    flash ? '#FFFFFF' : p.accentColor,
    outline,
    1.3
  );

  ctx.restore();

  // Overhead Nameplate & HP Bar (unflipped)
  ctx.save();
  ctx.translate(p.x, p.y - 38);

  if (isLocal) {
    drawPolygon(
      ctx,
      [
        [-5, -18],
        [5, -18],
        [0, -12],
      ],
      '#F59E0B'
    );
  }

  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(11, 18, 33, 0.78)';
  const nameW = Math.max(46, ctx.measureText(p.name).width + 12);
  ctx.fillRect(-nameW / 2, -11, nameW, 14);
  ctx.fillStyle = isLocal ? '#FDE68A' : '#F1F5F9';
  ctx.fillText(p.name, 0, -1);

  // HP Bar
  const barW = 42;
  const barH = 5;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-barW / 2 - 1, 5, barW + 2, barH + 2);
  const ratio = Math.max(0, Math.min(1, p.hp / p.maxHp));
  ctx.fillStyle = ratio > 0.45 ? '#10B981' : ratio > 0.22 ? '#F59E0B' : '#EF4444';
  ctx.fillRect(-barW / 2, 6, barW * ratio, barH);

  // Armor pips
  if (p.armor > 0) {
    for (let i = 0; i < Math.min(p.armor, 6); i++) {
      ctx.fillStyle = '#93C5FD';
      ctx.fillRect(-barW / 2 + i * 7, 13, 5, 3);
    }
  }

  // Active Rune Spin callout
  if (p.activeSpin) {
    const def = RUNES[p.activeSpin.runeId];
    ctx.font = '700 11px "Bricolage Grotesque", sans-serif';
    ctx.fillStyle = def.color;
    ctx.fillText(`✦ ${def.name}`, 0, -24);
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
  fx: RenderFx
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
  skyGrad.addColorStop(0, altFactor > 0.5 ? '#0B132B' : '#102542');
  skyGrad.addColorStop(0.6, altFactor > 0.5 ? '#1C2541' : '#1E4E79');
  skyGrad.addColorStop(1, '#2D6A9F');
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
      'rgba(226, 232, 240, 0.11)'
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

    // Pedestal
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

    // Floating octahedron crystal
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

    // Prompt if local player is close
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

  // Build Ghost Preview for Local Player
  if (localPlayer && localPlayer.alive && localPlayer.blocks > 0 && state.phase === 'FIGHTING') {
    const preview = getBuildPreviewTile(state, localPlayer, localInput);
    const gx = preview.gx * TILE_SIZE;
    const gy = preview.gy * TILE_SIZE;
    ctx.save();
    ctx.fillStyle = preview.valid ? 'rgba(245, 158, 11, 0.24)' : 'rgba(239, 68, 68, 0.2)';
    ctx.strokeStyle = preview.valid ? 'rgba(251, 191, 36, 0.85)' : 'rgba(248, 113, 113, 0.6)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.fillRect(gx, gy, TILE_SIZE, TILE_SIZE);
    ctx.strokeRect(gx + 1, gy + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    ctx.restore();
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
    drawLowPolyPlayer(ctx, p, p.id === localPlayerId, fx.time);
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
    ctx.font = '700 13px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0B1221';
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
  voidGrad.addColorStop(0.32, state.voidActive ? 'rgba(124, 58, 237, 0.52)' : 'rgba(109, 40, 217, 0.25)');
  voidGrad.addColorStop(0.45, '#4C1D95');
  voidGrad.addColorStop(1, '#090514');
  ctx.fillStyle = voidGrad;
  ctx.fillRect(voidLeft, state.voidY - 70, voidRight - voidLeft, height + 600);

  // Jagged low-poly void spikes along surface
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
    const intensity = Math.max(0, Math.min(0.45, (230 - (state.voidY - localPlayer.y)) / 230 * 0.45));
    const vig = ctx.createLinearGradient(0, height - 120, 0, height);
    vig.addColorStop(0, 'rgba(124, 58, 237, 0)');
    vig.addColorStop(1, `rgba(124, 58, 237, ${intensity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, height - 120, width, 120);
  }
}
