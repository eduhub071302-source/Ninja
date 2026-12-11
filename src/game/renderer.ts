import {
  Afterimage,
  Checkpoint,
  EnemyEntity,
  FloatingText,
  GroundPickup,
  HangBar,
  Hazard,
  IQSwitch,
  LevelConfig,
  MuzzleFlash,
  Platform,
  PlayerState,
  Projectile,
  PushCrate,
  ShadowZone,
  ShellCasing,
  ShockwaveRing,
  SlashArc,
  SwingRope,
  VerletNode,
  WeaponId,
} from './types';
import {
  computeHumanGait,
  computeHumanJumpPose,
  getPendulumBladeCenter,
  isFlameJetActive,
  solveTwoBoneIK,
} from './rules';
import { WORLD_HEIGHT } from './levels';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export class ParticlePool {
  public readonly items: Particle[];
  private cursor = 0;

  constructor(capacity = 280) {
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0,
      maxLife: 1,
      color: '#e5e7eb',
      gravity: 0,
    }));
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravity = 260
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.gravity = gravity;
  }

  public burst(
    x: number,
    y: number,
    count: number,
    speedMin: number,
    speedMax: number,
    color: string,
    gravity = 320,
    dirBiasX = 0
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.spawn(
        x,
        y,
        Math.cos(ang) * spd + dirBiasX,
        Math.sin(ang) * spd - 40,
        1.8 + Math.random() * 3.2,
        0.22 + Math.random() * 0.35,
        color,
        gravity
      );
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }
}

export interface RenderContextState {
  level: LevelConfig;
  platforms: Platform[];
  hangBars: HangBar[];
  ropes: SwingRope[];
  crates: PushCrate[];
  switches: IQSwitch[];
  checkpoints: Checkpoint[];
  hazards: Hazard[];
  shadowZones: ShadowZone[];
  pickups: GroundPickup[];
  player: PlayerState;
  enemies: EnemyEntity[];
  projectiles: Projectile[];
  muzzleFlashes: MuzzleFlash[];
  shellCasings: ShellCasing[];
  shockwaveRings: ShockwaveRing[];
  slashArcs: SlashArc[];
  afterimages: Afterimage[];
  floatingTexts: FloatingText[];
  particles: ParticlePool;
  cameraX: number;
  shakeX: number;
  shakeY: number;
  time: number;
  isTitle: boolean;
  nearbyPickupId: string | null;
  bossAlive: boolean;
}

export class ShadowRenderer {
  private ashSeeds: Array<{ x: number; y: number; spd: number; size: number; drift: number }>;
  private skyCache: HTMLCanvasElement | null = null;
  private skyCacheKey = '';

  constructor() {
    this.ashSeeds = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 197) % 1600,
      y: (i * 113) % 700,
      spd: 14 + (i % 7) * 5,
      size: 1.2 + (i % 3) * 0.85,
      drift: (i % 5) * 0.4 + 0.5,
    }));
  }

  private ensureSkyCache(width: number, height: number, level: LevelConfig): HTMLCanvasElement {
    const key = `${width}x${height}_${level.stageNumber}`;
    if (this.skyCache && this.skyCacheKey === key) return this.skyCache;

    const off = this.skyCache || document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d', { alpha: false });
    if (octx) {
      const sky = octx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#050608');
      sky.addColorStop(0.58, level.mistTint);
      sky.addColorStop(1, '#090b0f');
      octx.fillStyle = sky;
      octx.fillRect(0, 0, width, height);

      const moonX = width * level.moonXRatio;
      const moonY = height * 0.27;
      const moonR = Math.min(width, height) * 0.135 * level.moonScale;
      const haloR = moonR * 2.8;
      const halo = octx.createRadialGradient(moonX, moonY, moonR * 0.6, moonX, moonY, haloR);
      const isBloodMoon = level.stageNumber >= 7;
      halo.addColorStop(0, isBloodMoon ? 'rgba(220,38,38,0.26)' : 'rgba(226,232,240,0.18)');
      halo.addColorStop(0.55, isBloodMoon ? 'rgba(127,29,29,0.09)' : 'rgba(148,163,184,0.05)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = halo;
      octx.fillRect(moonX - haloR, moonY - haloR, haloR * 2, haloR * 2);

      octx.beginPath();
      octx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      octx.fillStyle = isBloodMoon ? '#c23a3a' : '#d8dee6';
      octx.fill();

      octx.beginPath();
      octx.arc(moonX + moonR * 0.16, moonY - moonR * 0.1, moonR * 0.85, 0, Math.PI * 2);
      octx.fillStyle = isBloodMoon ? 'rgba(80,12,16,0.28)' : 'rgba(148,163,184,0.18)';
      octx.fill();
    }
    this.skyCache = off;
    this.skyCacheKey = key;
    return off;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: RenderContextState
  ): void {
    const scale = height / WORLD_HEIGHT;
    const viewWorldW = width / scale;

    ctx.save();
    this.drawSkyAndParallax(ctx, width, height, state, scale);

    ctx.scale(scale, scale);
    ctx.translate(-state.cameraX + state.shakeX, state.shakeY);

    this.drawShadowZones(ctx, state.shadowZones, state.time, state.cameraX, viewWorldW);
    this.drawCheckpoints(ctx, state.checkpoints, state.time, state.cameraX, viewWorldW);
    this.drawToriiGate(ctx, state.level.exitX, state.level.exitY, state.time, state.bossAlive);
    this.drawHangBars(ctx, state.hangBars, state.cameraX, viewWorldW);
    this.drawRopes(ctx, state.ropes, state.cameraX, viewWorldW);
    this.drawPlatforms(ctx, state.platforms, state.cameraX, viewWorldW, state.time);
    this.drawSwitches(ctx, state.switches, state.time, state.cameraX, viewWorldW);
    this.drawCrates(ctx, state.crates, state.cameraX, viewWorldW);
    this.drawHazards(ctx, state.hazards, state.time, state.cameraX, viewWorldW);
    this.drawPickups(ctx, state.pickups, state.time, state.nearbyPickupId, state.cameraX, viewWorldW);
    this.drawAfterimages(ctx, state.afterimages);

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.x < state.cameraX - 180 || e.x > state.cameraX + viewWorldW + 180) continue;
      this.drawEnemy(ctx, e, state.time);
    }

    this.drawPlayer(ctx, state.player, state.time, state.isTitle);
    this.drawSlashArcs(ctx, state.slashArcs);
    this.drawMuzzleFlashes(ctx, state.muzzleFlashes);
    this.drawProjectiles(ctx, state.projectiles);
    this.drawShellCasings(ctx, state.shellCasings);
    this.drawShockwaveRings(ctx, state.shockwaveRings);
    this.drawParticles(ctx, state.particles);
    this.drawFloatingTexts(ctx, state.floatingTexts);

    ctx.restore();

    if (!state.isTitle && state.player.hp > 0 && state.player.hp <= state.player.maxHp * 0.28) {
      const pulse = 0.22 + Math.sin(state.time * 7) * 0.08;
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.32,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(185, 28, 28, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawSkyAndParallax(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: RenderContextState,
    scale: number
  ): void {
    const { level, cameraX, time } = state;
    const isBloodMoon = level.stageNumber >= 7;

    const skyCanvas = this.ensureSkyCache(width, height, level);
    ctx.drawImage(skyCanvas, 0, 0);

    // Distant jagged mountains
    const p1 = cameraX * 0.08 * scale;
    ctx.fillStyle = '#0d1016';
    ctx.beginPath();
    ctx.moveTo(0, height);
    const peakStep = 210 * scale;
    for (let x = -peakStep; x <= width + peakStep * 2; x += peakStep) {
      const idx = Math.floor((x + p1) / peakStep);
      const sx = x - (p1 % peakStep);
      const peakH = (165 + Math.abs(Math.sin(idx * 1.9)) * 135) * scale;
      ctx.lineTo(sx, height - peakH);
      ctx.lineTo(sx + peakStep * 0.55, height - peakH * 0.56);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Pagoda silhouettes & hills
    const p2 = cameraX * 0.18 * scale;
    ctx.fillStyle = '#090b10';
    const tileW = 460 * scale;
    const startTile = Math.floor(p2 / tileW) - 1;
    const endTile = startTile + Math.ceil(width / tileW) + 3;
    for (let t = startTile; t <= endTile; t++) {
      const baseX = t * tileW - p2;
      const groundH = height * 0.76;
      ctx.beginPath();
      ctx.moveTo(baseX - 60 * scale, height);
      ctx.quadraticCurveTo(baseX + tileW * 0.5, groundH - 55 * scale, baseX + tileW + 60 * scale, height);
      ctx.fill();

      if (Math.abs(t) % 2 === 1) {
        this.drawPagodaSilhouette(ctx, baseX + tileW * 0.45, groundH - 18 * scale, scale * 0.85);
      }
    }

    // Swaying segmented bamboo stalks
    const p3 = cameraX * 0.34 * scale;
    ctx.strokeStyle = 'rgba(11, 14, 19, 0.84)';
    const bambooSpacing = 128 * scale;
    const bStart = Math.floor(p3 / bambooSpacing) - 1;
    const bEnd = bStart + Math.ceil(width / bambooSpacing) + 3;
    for (let b = bStart; b <= bEnd; b++) {
      if (Math.abs(b * 7) % 3 === 0) continue;
      const bx = b * bambooSpacing - p3;
      const sway = Math.sin(time * 1.1 + b * 0.9) * 10 * scale;
      const bw = (4 + (Math.abs(b) % 3) * 2) * scale;
      ctx.lineWidth = bw;
      ctx.beginPath();
      ctx.moveTo(bx, height);
      ctx.quadraticCurveTo(bx + sway * 0.5, height * 0.55, bx + sway, height * 0.12);
      ctx.stroke();
    }

    // Drifting ash specks
    ctx.fillStyle = isBloodMoon ? 'rgba(248, 113, 113, 0.34)' : 'rgba(203, 213, 225, 0.22)';
    for (let i = 0; i < this.ashSeeds.length; i++) {
      const a = this.ashSeeds[i];
      const ax = (((a.x - time * a.spd * 1.5 - cameraX * 0.15) % width) + width) % width;
      const ay = (((a.y + time * a.spd * 0.65) % height) + height) % height;
      ctx.fillRect(ax, ay, a.size, a.size);
    }
  }

  private drawPagodaSilhouette(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    s: number
  ): void {
    ctx.fillStyle = '#080a0e';
    for (let tier = 0; tier < 3; tier++) {
      const y = baseY - tier * 36 * s;
      const w = (74 - tier * 14) * s;
      const h = 24 * s;
      ctx.fillRect(cx - w * 0.34, y - h, w * 0.68, h);
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.65, y - h + 3 * s);
      ctx.quadraticCurveTo(cx, y - h - 14 * s, cx + w * 0.65, y - h + 3 * s);
      ctx.lineTo(cx + w * 0.45, y - h - 5 * s);
      ctx.lineTo(cx - w * 0.45, y - h - 5 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(cx - 2 * s, baseY - 132 * s, 4 * s, 26 * s);
  }

  private drawShadowZones(
    ctx: CanvasRenderingContext2D,
    zones: ShadowZone[],
    time: number,
    cameraX: number,
    viewW: number
  ): void {
    for (const z of zones) {
      if (z.x + z.w < cameraX - 80 || z.x > cameraX + viewW + 80) continue;

      const grad = ctx.createLinearGradient(z.x, z.y, z.x, z.y + z.h);
      grad.addColorStop(0, 'rgba(4, 5, 8, 0.08)');
      grad.addColorStop(0.5, 'rgba(4, 5, 8, 0.72)');
      grad.addColorStop(1, 'rgba(4, 5, 8, 0.92)');
      ctx.fillStyle = grad;
      ctx.fillRect(z.x, z.y, z.w, z.h);

      if (z.kind === 'bamboo') {
        ctx.strokeStyle = '#0b0e13';
        for (let i = 0; i < 6; i++) {
          const sx = z.x + 12 + (i * (z.w - 24)) / 5;
          const sway = Math.sin(time * 1.6 + i) * 4;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(sx, z.y + z.h);
          ctx.quadraticCurveTo(sx + sway * 0.5, z.y + z.h * 0.5, sx + sway, z.y - 12);
          ctx.stroke();
        }
      } else if (z.kind === 'pillar') {
        ctx.fillStyle = '#080a0f';
        ctx.fillRect(z.x + 14, z.y + 8, z.w - 28, z.h - 8);
        ctx.fillStyle = '#141923';
        ctx.fillRect(z.x + 6, z.y + 4, z.w - 12, 12);
        ctx.fillRect(z.x + 10, z.y + z.h - 14, z.w - 20, 14);
      } else {
        ctx.fillStyle = '#090b10';
        ctx.fillRect(z.x + 16, z.y + 24, z.w - 32, z.h - 24);
        ctx.beginPath();
        ctx.moveTo(z.x - 2, z.y + 30);
        ctx.quadraticCurveTo(z.x + z.w * 0.5, z.y + 2, z.x + z.w + 2, z.y + 30);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(z.x + 2, z.y + z.h - 14, z.w - 4, 12);
      ctx.setLineDash([]);
    }
  }

  private drawToriiGate(
    ctx: CanvasRenderingContext2D,
    x: number,
    floorY: number,
    time: number,
    bossAlive: boolean
  ): void {
    ctx.save();
    const glow = ctx.createRadialGradient(x, floorY - 78, 10, x, floorY - 78, 125);
    glow.addColorStop(0, bossAlive ? 'rgba(148,163,184,0.12)' : 'rgba(220,38,38,0.3)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 130, floorY - 210, 260, 220);

    ctx.fillStyle = '#07090d';
    // Stone plinth bases
    ctx.fillRect(x - 60, floorY - 14, 26, 14);
    ctx.fillRect(x + 34, floorY - 14, 26, 14);
    // Pillars
    ctx.fillRect(x - 54, floorY - 156, 14, 142);
    ctx.fillRect(x + 40, floorY - 156, 14, 142);
    // Lower crossbeam
    ctx.fillRect(x - 70, floorY - 128, 140, 12);
    // Curved kasagi lintel
    ctx.beginPath();
    ctx.moveTo(x - 88, floorY - 160);
    ctx.quadraticCurveTo(x, floorY - 146, x + 88, floorY - 160);
    ctx.lineTo(x + 78, floorY - 143);
    ctx.quadraticCurveTo(x, floorY - 135, x - 78, floorY - 143);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = bossAlive ? 'rgba(148, 163, 184, 0.35)' : '#dc2626';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 76, floorY - 150);
    ctx.quadraticCurveTo(x, floorY - 140, x + 76, floorY - 150);
    ctx.stroke();

    const sway = Math.sin(time * 2.6) * 4;
    ctx.fillStyle = bossAlive ? '#64748b' : '#e5e7eb';
    ctx.fillRect(x - 4 + sway * 0.4, floorY - 116, 8, 22);
    ctx.restore();
  }

  /**
   * Realistic terrain shapes: stone flagstone ground with jagged rock cliffs,
   * solid temple masonry walls (non-damaging!), curved kawara pagoda roof ledges,
   * rope-suspended collapsing plank bridges, and iron-framed moving platforms.
   */
  private drawPlatforms(
    ctx: CanvasRenderingContext2D,
    platforms: Platform[],
    cameraX: number,
    viewW: number,
    time: number
  ): void {
    for (const p of platforms) {
      if (p.collapseState === 'fallen') continue;
      if (p.x + p.w < cameraX - 120 || p.x > cameraX + viewW + 120) continue;

      let ox = 0;
      if (p.collapseState === 'shaking') {
        ox = Math.sin(time * 55) * 3.5;
      }

      if (p.kind === 'solid') {
        // Sculpted rocky cliff earth with sloped edges
        ctx.fillStyle = '#06070a';
        ctx.beginPath();
        ctx.moveTo(p.x - 6, p.y + p.h);
        ctx.lineTo(p.x, p.y + 8);
        ctx.lineTo(p.x + 8, p.y);
        ctx.lineTo(p.x + p.w - 8, p.y);
        ctx.lineTo(p.x + p.w, p.y + 8);
        ctx.lineTo(p.x + p.w + 6, p.y + p.h);
        ctx.closePath();
        ctx.fill();

        // Weathered temple stone flagstone coping along top
        ctx.fillStyle = '#11151d';
        ctx.fillRect(p.x + 2, p.y, p.w - 4, 11);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
        ctx.fillRect(p.x + 4, p.y, p.w - 8, 2);

        const visStart = Math.max(p.x + 18, cameraX - 50);
        const visEnd = Math.min(p.x + p.w - 18, cameraX + viewW + 50);

        // Stone block seams (single batched path)
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const firstSeam = Math.ceil((visStart - p.x) / 44) * 44 + p.x;
        for (let sx = firstSeam; sx < visEnd; sx += 44) {
          ctx.moveTo(sx, p.y);
          ctx.lineTo(sx, p.y + 11);
        }
        ctx.stroke();

        // Rock strata cracks (single batched path)
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const firstCrack = Math.ceil((visStart - p.x) / 74) * 74 + p.x;
        for (let rx = firstCrack; rx < visEnd - 24; rx += 74) {
          ctx.moveTo(rx, p.y + 22);
          ctx.lineTo(rx + 26, p.y + 34);
          ctx.lineTo(rx + 46, p.y + 26);
        }
        ctx.stroke();

        // Wind-blown grass tufts along top (single batched path)
        ctx.strokeStyle = '#07090d';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const firstGrass = Math.ceil((visStart - p.x) / 42) * 42 + p.x;
        for (let gx = firstGrass; gx < visEnd; gx += 42) {
          const sway = Math.sin(time * 2.2 + gx * 0.05) * 2;
          ctx.moveTo(gx, p.y);
          ctx.lineTo(gx - 4 + sway, p.y - 9);
          ctx.moveTo(gx + 3, p.y);
          ctx.lineTo(gx + 7 + sway, p.y - 7);
        }
        ctx.stroke();
      } else if (p.kind === 'wall') {
        // Solid stone temple masonry wall (safe to touch/climb — zero HP damage!)
        ctx.fillStyle = '#0c0f15';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        // Sculpted stone roof cap
        ctx.beginPath();
        ctx.moveTo(p.x - 7, p.y + 6);
        ctx.lineTo(p.x + p.w * 0.5, p.y - 7);
        ctx.lineTo(p.x + p.w + 7, p.y + 6);
        ctx.closePath();
        ctx.fillStyle = '#151a24';
        ctx.fill();
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Cut stone brick courses
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.14)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let by = p.y + 18; by < p.y + p.h - 4; by += 18) {
          ctx.moveTo(p.x, by);
          ctx.lineTo(p.x + p.w, by);
        }
        ctx.stroke();
        ctx.strokeRect(p.x + 0.5, p.y + 5, p.w - 1, p.h - 5);

        // Climbable stone handhold grip notches along both vertical faces
        if (p.climbable !== false) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
          for (let gy = p.y + 16; gy < p.y + p.h - 14; gy += 22) {
            ctx.fillRect(p.x - 2, gy, 4, 5);
            ctx.fillRect(p.x + p.w - 2, gy + 9, 4, 5);
          }
        }
      } else if (p.kind === 'gate') {
        // IQ puzzle sliding iron portcullis gate inside carved stone archway
        const openRatio = p.openOffset ?? (p.isOpen ? 1 : 0);
        const visibleH = Math.max(10, p.h * (1 - openRatio));
        const frameTop = p.y - 12;

        // Heavy stone arch lintel overhead
        ctx.fillStyle = '#11151d';
        ctx.fillRect(p.x - 10, frameTop, p.w + 20, 14);
        ctx.strokeStyle = openRatio > 0.7 ? 'rgba(250, 204, 21, 0.7)' : 'rgba(220, 38, 38, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(p.x - 10, frameTop, p.w + 20, 14);

        // Sliding iron gate grille
        ctx.fillStyle = '#090c12';
        ctx.fillRect(p.x, p.y, p.w, visibleH);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(p.x, p.y, p.w, visibleH);

        // Vertical iron bars & horizontal cross-braces
        ctx.beginPath();
        for (let bx = p.x + 7; bx < p.x + p.w - 4; bx += 9) {
          ctx.moveTo(bx, p.y);
          ctx.lineTo(bx, p.y + visibleH);
        }
        for (let by = p.y + 24; by < p.y + visibleH - 12; by += 28) {
          ctx.moveTo(p.x, by);
          ctx.lineTo(p.x + p.w, by);
        }
        ctx.stroke();

        // Spiked bottom teeth on portcullis
        ctx.fillStyle = openRatio > 0.7 ? '#facc15' : '#dc2626';
        for (let sx = p.x + 3; sx < p.x + p.w - 4; sx += 9) {
          ctx.beginPath();
          ctx.moveTo(sx, p.y + visibleH);
          ctx.lineTo(sx + 3.5, p.y + visibleH + 8);
          ctx.lineTo(sx + 7, p.y + visibleH);
          ctx.closePath();
          ctx.fill();
        }
      } else if (p.kind === 'bridge_lift') {
        // Retractable drawbridge unlocked by switches/bells
        const openRatio = p.openOffset ?? (p.isOpen ? 1 : 0);
        // Anchored stone abutment sockets on left & right
        ctx.fillStyle = '#141923';
        ctx.fillRect(p.x - 8, p.y - 4, 12, p.h + 10);
        ctx.fillRect(p.x + p.w - 4, p.y - 4, 12, p.h + 10);

        if (openRatio > 0.05) {
          const curW = p.w * openRatio;
          ctx.fillStyle = '#10141c';
          ctx.fillRect(p.x, p.y, curW, p.h);
          ctx.fillStyle = openRatio > 0.85 ? '#facc15' : '#ef4444';
          ctx.fillRect(p.x, p.y, curW, 2.5);
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let px = p.x + 22; px < p.x + curW - 8; px += 22) {
            ctx.moveTo(px, p.y);
            ctx.lineTo(px, p.y + p.h);
          }
          ctx.stroke();
        } else {
          // Dotted outline indicating retracted bridge gap
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.38)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 6]);
          ctx.strokeRect(p.x + 4, p.y + 2, p.w - 8, p.h - 4);
          ctx.setLineDash([]);
        }
      } else if (p.kind === 'oneway') {
        // Curved Japanese pagoda roof tile (kawara) ledge with wooden rafters
        ctx.fillStyle = '#0c0f16';
        ctx.beginPath();
        ctx.moveTo(p.x - 10, p.y + 7);
        ctx.quadraticCurveTo(p.x, p.y - 2, p.x + 12, p.y);
        ctx.lineTo(p.x + p.w - 12, p.y);
        ctx.quadraticCurveTo(p.x + p.w, p.y - 2, p.x + p.w + 10, p.y + 7);
        ctx.lineTo(p.x + p.w - 4, p.y + p.h);
        ctx.lineTo(p.x + 4, p.y + p.h);
        ctx.closePath();
        ctx.fill();

        // Moonlit tiled top edge
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p.x - 8, p.y + 5);
        ctx.lineTo(p.x + 10, p.y + 1);
        ctx.lineTo(p.x + p.w - 10, p.y + 1);
        ctx.lineTo(p.x + p.w + 8, p.y + 5);
        ctx.stroke();

        // Wooden beam rafters beneath roof
        ctx.fillStyle = '#07090d';
        ctx.fillRect(p.x + 14, p.y + p.h, 8, 12);
        ctx.fillRect(p.x + p.w - 22, p.y + p.h, 8, 12);
      } else if (p.kind === 'collapsing') {
        // Rope suspension wooden plank bridge
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x + ox, p.y + 8);
        ctx.quadraticCurveTo(p.x + p.w * 0.5 + ox, p.y + 16, p.x + p.w + ox, p.y + 8);
        ctx.stroke();

        const planks = Math.max(4, Math.floor(p.w / 22));
        const pw = p.w / planks;
        for (let i = 0; i < planks; i++) {
          const px = p.x + i * pw + ox + 1.5;
          const sag = Math.sin((i / (planks - 1)) * Math.PI) * 3;
          ctx.fillStyle = p.collapseState === 'shaking' ? '#3b151a' : '#181c24';
          ctx.fillRect(px, p.y + sag, pw - 3, 11);
          ctx.fillStyle =
            p.collapseState === 'shaking' ? '#ef4444' : 'rgba(203, 213, 225, 0.26)';
          ctx.fillRect(px, p.y + sag, pw - 3, 2);
        }
      } else if (p.kind === 'moving') {
        // Iron-riveted shadow lift platform with underside thruster glow
        ctx.fillStyle = '#0d1118';
        ctx.beginPath();
        ctx.moveTo(p.x + 6, p.y);
        ctx.lineTo(p.x + p.w - 6, p.y);
        ctx.lineTo(p.x + p.w, p.y + 8);
        ctx.lineTo(p.x + p.w - 10, p.y + p.h);
        ctx.lineTo(p.x + 10, p.y + p.h);
        ctx.lineTo(p.x, p.y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x + 6, p.y + 1);
        ctx.lineTo(p.x + p.w - 6, p.y + 1);
        ctx.stroke();
        // Rivet dots
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(p.x + 14, p.y + 7, 3, 3);
        ctx.fillRect(p.x + p.w - 17, p.y + 7, 3, 3);
      }
    }
  }

  private drawHangBars(
    ctx: CanvasRenderingContext2D,
    bars: HangBar[],
    cameraX: number,
    viewW: number
  ): void {
    for (const b of bars) {
      if (b.x + b.w < cameraX - 100 || b.x > cameraX + viewW + 100) continue;

      // Ceiling support chains
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(b.x + 12, 0);
      ctx.lineTo(b.x + 12, b.y);
      ctx.moveTo(b.x + b.w - 12, 0);
      ctx.lineTo(b.x + b.w - 12, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Forged overhead ninja traversal bar with crimson cloth grip wraps
      ctx.fillStyle = '#141923';
      ctx.fillRect(b.x, b.y - 4, b.w, 8);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.fillRect(b.x + 2, b.y - 4, b.w - 4, 2);

      // End iron brackets
      ctx.fillStyle = '#090b10';
      ctx.fillRect(b.x - 4, b.y - 7, 8, 14);
      ctx.fillRect(b.x + b.w - 4, b.y - 7, 8, 14);

      // Grip tape bands along bar
      ctx.fillStyle = '#dc2626';
      for (let gx = b.x + 22; gx < b.x + b.w - 20; gx += 36) {
        ctx.fillRect(gx, b.y - 4, 8, 8);
      }
    }
  }

  private drawRopes(
    ctx: CanvasRenderingContext2D,
    ropes: SwingRope[],
    cameraX: number,
    viewW: number
  ): void {
    for (const r of ropes) {
      if (r.pivotX < cameraX - 320 || r.pivotX > cameraX + viewW + 320) continue;
      const tipX = r.pivotX + Math.sin(r.angle) * r.length;
      const tipY = r.pivotY + Math.cos(r.angle) * r.length;

      // Ceiling iron anchor ring
      ctx.fillStyle = '#181e2a';
      ctx.beginPath();
      ctx.arc(r.pivotX, r.pivotY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Braided hemp/shadow rope shaft
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.pivotX, r.pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(r.pivotX, r.pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crimson grab knot at bottom tip
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  private drawCrates(
    ctx: CanvasRenderingContext2D,
    crates: PushCrate[],
    cameraX: number,
    viewW: number
  ): void {
    for (const c of crates) {
      if (c.x + c.w < cameraX - 100 || c.x > cameraX + viewW + 100) continue;
      // Heavy temple stone counterweight block with iron corner brackets
      ctx.fillStyle = '#141924';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2);

      // Diagonal iron cross-straps
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x + 6, c.y + 6);
      ctx.lineTo(c.x + c.w - 6, c.y + c.h - 6);
      ctx.moveTo(c.x + c.w - 6, c.y + 6);
      ctx.lineTo(c.x + 6, c.y + c.h - 6);
      ctx.stroke();

      // Crimson seal emblem at center
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(c.x + c.w * 0.5 - 5, c.y + c.h * 0.5 - 5, 10, 10);
      ctx.fillStyle = '#090b10';
      ctx.fillRect(c.x + c.w * 0.5 - 2, c.y + c.h * 0.5 - 2, 4, 4);
    }
  }

  private drawSwitches(
    ctx: CanvasRenderingContext2D,
    switches: IQSwitch[],
    time: number,
    cameraX: number,
    viewW: number
  ): void {
    for (const sw of switches) {
      if (sw.x + sw.w < cameraX - 100 || sw.x > cameraX + viewW + 100) continue;
      if (sw.kind === 'pressure_plate') {
        const depressed = sw.activated ? 5 : 0;
        // Stone housing base
        ctx.fillStyle = '#0d1118';
        ctx.fillRect(sw.x - 4, sw.y + sw.h - 6, sw.w + 8, 6);
        // Moving pressure slab
        ctx.fillStyle = sw.activated ? '#eab308' : '#7f1d1d';
        ctx.fillRect(sw.x, sw.y + depressed, sw.w, Math.max(4, sw.h - depressed));
        ctx.strokeStyle = sw.activated ? '#fef08a' : '#ef4444';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(sw.x, sw.y + depressed, sw.w, Math.max(4, sw.h - depressed));
      } else if (sw.kind === 'bell_target') {
        const cx = sw.x + sw.w * 0.5;
        const cy = sw.y + sw.h * 0.5;
        const sway = sw.activated ? Math.sin(time * 22) * 0.14 : Math.sin(time * 1.8) * 0.04;
        ctx.save();
        ctx.translate(cx, sw.y);
        ctx.rotate(sway);
        // Hanging chain
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(0, 4);
        ctx.stroke();
        // Cast bronze temple bell (Bonsho)
        ctx.fillStyle = sw.activated ? '#ca8a04' : '#334155';
        ctx.strokeStyle = sw.activated ? '#fef08a' : '#e2e8f0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-11, 4);
        ctx.quadraticCurveTo(0, -2, 11, 4);
        ctx.lineTo(15, 28);
        ctx.lineTo(-15, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crimson tassel & target ring
        ctx.fillStyle = sw.activated ? '#fef08a' : '#dc2626';
        ctx.beginPath();
        ctx.arc(0, 17, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (!sw.activated) {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
          ctx.font = '700 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('STRIKE', cx, cy + 28);
        }
      } else if (sw.kind === 'wall_lever') {
        const cx = sw.x + sw.w * 0.5;
        const cy = sw.y + sw.h * 0.5;
        ctx.fillStyle = '#141923';
        ctx.fillRect(sw.x, sw.y, sw.w, sw.h);
        ctx.strokeStyle = sw.activated ? '#facc15' : '#ef4444';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(sw.x, sw.y, sw.w, sw.h);
        // Pivoting iron handle
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (sw.activated ? 13 : -13), cy - 14);
        ctx.stroke();
        ctx.fillStyle = sw.activated ? '#facc15' : '#dc2626';
        ctx.beginPath();
        ctx.arc(cx + (sw.activated ? 13 : -13), cy - 14, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawCheckpoints(
    ctx: CanvasRenderingContext2D,
    checkpoints: Checkpoint[],
    time: number,
    cameraX: number,
    viewW: number
  ): void {
    for (const cp of checkpoints) {
      if (cp.x < cameraX - 100 || cp.x > cameraX + viewW + 100) continue;
      // Traditional Japanese Stone Toro Lantern
      if (cp.activated) {
        const glow = ctx.createRadialGradient(cp.x, cp.y - 46, 4, cp.x, cp.y - 46, 56);
        glow.addColorStop(0, 'rgba(251, 146, 60, 0.42)');
        glow.addColorStop(0.5, 'rgba(220, 38, 38, 0.16)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cp.x - 60, cp.y - 102, 120, 112);
      }

      ctx.fillStyle = '#0d1016';
      ctx.strokeStyle = cp.activated ? 'rgba(251, 191, 36, 0.55)' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.3;
      // Plinth & shaft
      ctx.fillRect(cp.x - 14, cp.y - 10, 28, 10);
      ctx.fillRect(cp.x - 6, cp.y - 38, 12, 28);
      // Lantern firebox
      ctx.fillRect(cp.x - 11, cp.y - 54, 22, 16);
      ctx.strokeRect(cp.x - 11, cp.y - 54, 22, 16);
      // Curved lantern roof
      ctx.beginPath();
      ctx.moveTo(cp.x - 19, cp.y - 53);
      ctx.quadraticCurveTo(cp.x, cp.y - 68, cp.x + 19, cp.y - 53);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (cp.activated) {
        const flicker = Math.sin(time * 16 + cp.x) * 1.4;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(cp.x, cp.y - 46, 4.5, 6 + flicker * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawHazards(
    ctx: CanvasRenderingContext2D,
    hazards: Hazard[],
    time: number,
    cameraX: number,
    viewW: number
  ): void {
    for (const h of hazards) {
      if (h.kind === 'spikes') {
        if (h.x + h.w < cameraX - 80 || h.x > cameraX + viewW + 80) continue;
        const count = Math.max(4, Math.floor(h.w / 13));
        const sw = h.w / count;
        for (let i = 0; i < count; i++) {
          const sx = h.x + i * sw;
          const tipOffset = (i % 2 === 0 ? -6 : -2);
          ctx.beginPath();
          ctx.moveTo(sx, h.y + h.h);
          ctx.lineTo(sx + sw * 0.45, h.y + tipOffset);
          ctx.lineTo(sx + sw, h.y + h.h);
          ctx.closePath();
          ctx.fillStyle = '#090b0f';
          ctx.fill();
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.6)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      } else if (h.kind === 'low_beam') {
        if (h.x + h.w < cameraX - 80 || h.x > cameraX + viewW + 80) continue;
        // Thick linked chains
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(h.x + 20, 0);
        ctx.lineTo(h.x + 20, h.y);
        ctx.moveTo(h.x + h.w - 20, 0);
        ctx.lineTo(h.x + h.w - 20, h.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Forged iron beam housing with bevels
        ctx.fillStyle = '#080a0f';
        ctx.fillRect(h.x, h.y, h.w, h.h);
        ctx.fillStyle = '#141923';
        ctx.fillRect(h.x + 6, h.y + 6, h.w - 12, 8);
        ctx.fillRect(h.x + 6, h.y + h.h - 10, h.w - 12, 6);
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.2)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(h.x, h.y, h.w, h.h);

        // Serrated crimson blades on underside
        const teeth = Math.max(5, Math.floor(h.w / 16));
        const tw = h.w / teeth;
        ctx.fillStyle = '#dc2626';
        for (let i = 0; i < teeth; i++) {
          const tx = h.x + i * tw;
          ctx.beginPath();
          ctx.moveTo(tx + 2, h.y + h.h);
          ctx.lineTo(tx + tw * 0.5, h.y + h.h + 9);
          ctx.lineTo(tx + tw - 2, h.y + h.h);
          ctx.closePath();
          ctx.fill();
        }
      } else if (h.kind === 'pendulum' && h.pivotX !== undefined && h.pivotY !== undefined) {
        if (h.pivotX < cameraX - 300 || h.pivotX > cameraX + viewW + 300) continue;
        const pos = getPendulumBladeCenter({
          pivotX: h.pivotX,
          pivotY: h.pivotY,
          length: h.length ?? 220,
          maxAngle: h.maxAngle ?? 0.8,
          speed: h.speed ?? 2.2,
          phase: h.phase ?? 0,
          time,
        });

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 3]);
        ctx.beginPath();
        ctx.moveTo(h.pivotX, h.pivotY);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#0f131b';
        ctx.beginPath();
        ctx.arc(h.pivotX, h.pivotY, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(-pos.angle);
        const r = h.bladeRadius ?? 25;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0.12 * Math.PI, 0.88 * Math.PI, false);
        ctx.lineTo(0, -14);
        ctx.closePath();
        ctx.fillStyle = '#0b0d12';
        ctx.fill();
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, r - 2.5, 0.18 * Math.PI, 0.82 * Math.PI, false);
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      } else if (h.kind === 'flame_jet') {
        if (h.x + h.w < cameraX - 100 || h.x > cameraX + viewW + 100) continue;
        const period = h.cyclePeriod ?? 2.8;
        const activeRatio = h.activeRatio ?? 0.45;
        const phase = h.phase ?? 0;
        const active = isFlameJetActive({ time, phase, cyclePeriod: period, activeRatio });
        const norm = (((time + phase) % period) + period) % period;
        const warning = !active && norm > period - 0.45;

        // Forged iron floor vent grate
        const baseY = h.y + h.h;
        ctx.fillStyle = '#11151d';
        ctx.fillRect(h.x - 4, baseY - 8, h.w + 8, 9);
        ctx.strokeStyle = active ? '#f97316' : warning ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(h.x - 4, baseY - 8, h.w + 8, 9);

        if (warning) {
          // Pre-ignition ember warning flicker
          const flick = 6 + Math.sin(time * 42) * 3;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.beginPath();
          ctx.ellipse(h.x + h.w * 0.5, baseY - 10, h.w * 0.4, flick, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (active) {
          // Roaring multi-layered crimson/orange/white vertical flame column
          const cx = h.x + h.w * 0.5;
          const sway = Math.sin(time * 28 + h.x) * 5;
          ctx.fillStyle = 'rgba(220, 38, 38, 0.82)';
          ctx.beginPath();
          ctx.moveTo(h.x, baseY - 6);
          ctx.quadraticCurveTo(h.x - 4 + sway, h.y + h.h * 0.4, cx + sway * 1.2, h.y - 6);
          ctx.quadraticCurveTo(h.x + h.w + 4 + sway, h.y + h.h * 0.4, h.x + h.w, baseY - 6);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(251, 146, 60, 0.9)';
          ctx.beginPath();
          ctx.moveTo(h.x + 5, baseY - 6);
          ctx.quadraticCurveTo(cx + sway * 0.6, h.y + h.h * 0.35, cx + sway * 0.8, h.y + 14);
          ctx.quadraticCurveTo(cx + 8, h.y + h.h * 0.45, h.x + h.w - 5, baseY - 6);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(cx - 5, baseY - 6);
          ctx.lineTo(cx + sway * 0.3, h.y + h.h * 0.42);
          ctx.lineTo(cx + 5, baseY - 6);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    pickups: GroundPickup[],
    time: number,
    nearbyPickupId: string | null,
    cameraX: number,
    viewW: number
  ): void {
    for (const pk of pickups) {
      if (pk.collected) continue;
      if (pk.x < cameraX - 100 || pk.x > cameraX + viewW + 100) continue;

      const bob = pk.grounded ? Math.sin(time * 3.4 + pk.bobPhase) * 3.5 : 0;
      const isNear = pk.id === nearbyPickupId;

      const beamColor =
        pk.kind === 'ammo_pack'
          ? 'rgba(250, 204, 21, 0.25)'
          : pk.kind === 'med_scroll'
          ? 'rgba(248, 113, 113, 0.28)'
          : isNear
          ? 'rgba(220, 38, 38, 0.34)'
          : 'rgba(226, 232, 240, 0.15)';

      const beam = ctx.createLinearGradient(pk.x, pk.y - 52, pk.x, pk.y + 16);
      beam.addColorStop(0, 'rgba(0, 0, 0, 0)');
      beam.addColorStop(1, beamColor);
      ctx.fillStyle = beam;
      ctx.fillRect(pk.x - 16, pk.y - 52, 32, 68);

      ctx.strokeStyle = isNear ? '#ef4444' : 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = isNear ? 2 : 1.2;
      ctx.beginPath();
      ctx.ellipse(pk.x, pk.y + 14, isNear ? 22 : 16, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(pk.x, pk.y - 5 + bob);
      if (pk.kind === 'ammo_pack') {
        // Tactical Ammo Box Crate
        ctx.fillStyle = '#141820';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-12, -8, 24, 16);
        ctx.strokeRect(-12, -8, 24, 16);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-7, -3, 3, 7);
        ctx.fillRect(-1.5, -3, 3, 7);
        ctx.fillRect(4, -3, 3, 7);
      } else if (pk.kind === 'med_scroll') {
        // Crimson Healing Scroll
        ctx.fillStyle = '#1a0e11';
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-11, -7, 22, 14);
        ctx.strokeRect(-11, -7, 22, 14);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-2, -4.5, 4, 9);
        ctx.fillRect(-4.5, -2, 9, 4);
      } else if (pk.weaponId) {
        this.drawWeaponSilhouette(ctx, pk.weaponId, 1.08, isNear ? '#f87171' : '#e5e7eb');
      }
      ctx.restore();

      if (isNear) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        const label =
          pk.kind === 'ammo_pack'
            ? 'GRAB AMMO'
            : pk.kind === 'med_scroll'
            ? 'GRAB HEAL'
            : `GRAB ${pk.weaponId?.replace('_', ' ').toUpperCase()}`;
        ctx.fillText(label, pk.x, pk.y - 34 + bob * 0.4);
      }
    }
  }

  private drawWeaponSilhouette(
    ctx: CanvasRenderingContext2D,
    weaponId: WeaponId,
    scale: number,
    strokeColor: string
  ): void {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = '#0b0d12';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (weaponId === 'knives') {
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.rotate(-0.65);
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath();
        ctx.moveTo(-2, -2);
        ctx.lineTo(15, 0);
        ctx.lineTo(-2, 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-2, -4);
        ctx.lineTo(-2, 4);
        ctx.stroke();
        ctx.restore();
      }
    } else if (weaponId === 'kunai_blade') {
      // Twin-pronged Viper Sai
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(16, 0);
      ctx.moveTo(-4, -8);
      ctx.quadraticCurveTo(0, -3, 6, -6);
      ctx.moveTo(-4, 8);
      ctx.quadraticCurveTo(0, 3, 6, 6);
      ctx.stroke();
    } else if (weaponId === 'katana' || weaponId === 'odachi') {
      const len = weaponId === 'odachi' ? 28 : 21;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = weaponId === 'odachi' ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, 7);
      ctx.quadraticCurveTo(2, 3, len, -11);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-16, 7);
      ctx.lineTo(-8, 5);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-7, 9);
      ctx.stroke();
    } else if (weaponId === 'nunchaku') {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-12, 8);
      ctx.lineTo(-4, -5);
      ctx.moveTo(12, 8);
      ctx.lineTo(4, -5);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(4, -5);
      ctx.stroke();
    } else if (weaponId === 'shuriken') {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a + 0.5) * 3.8, Math.sin(a + 0.5) * 3.8);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (weaponId === 'kunai_bomb') {
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(2, -6);
      ctx.lineTo(15, 0);
      ctx.lineTo(2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (weaponId === 'shotgun') {
      ctx.beginPath();
      ctx.moveTo(-18, -3);
      ctx.lineTo(18, -3);
      ctx.lineTo(18, 2);
      ctx.lineTo(-6, 2);
      ctx.lineTo(-14, 10);
      ctx.lineTo(-19, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.lineTo(10, 2);
      ctx.stroke();
    } else if (weaponId === 'gun') {
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(16, -4);
      ctx.lineTo(16, 2);
      ctx.lineTo(-3, 2);
      ctx.lineTo(-6, 12);
      ctx.lineTo(-12, 12);
      ctx.lineTo(-10, 2);
      ctx.lineTo(-14, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-5, 0, 4, 0, Math.PI * 2);
      ctx.arc(5, 0, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, images: Afterimage[]): void {
    for (const ai of images) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (ai.life / ai.maxLife) * 0.55);
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.rotation);
      ctx.scale(ai.facing, 1);
      ctx.fillStyle = ai.color;
      const h = ai.crouched ? 36 : 58;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, h * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Renders a Position-Based Verlet cloth chain as a smooth, filled tapered fabric ribbon
   * with quadratic edge interpolation, central fabric fold crease, moonlit top highlight,
   * and optional forked shinobi cloth tail!
   */
  private drawVerletClothRibbon(
    ctx: CanvasRenderingContext2D,
    nodes: VerletNode[],
    baseHalfW: number,
    tipHalfW: number,
    fill: string,
    creaseColor: string,
    rimColor: string,
    alpha: number,
    forkedTip = false
  ): void {
    const n = nodes.length;
    if (n < 2) return;

    const topPts: Array<{ x: number; y: number }> = [];
    const botPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < n; i++) {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(n - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;

      const t = i / (n - 1);
      // Slight gentle billow near mid-ribbon before tapering crisply to tip
      const billow = Math.sin(t * Math.PI) * 0.18 * baseHalfW;
      const halfW = baseHalfW * (1 - t) + tipHalfW * t + billow;

      topPts.push({ x: nodes[i].x + nx * halfW, y: nodes[i].y + ny * halfW });
      botPts.push({ x: nodes[i].x - nx * halfW, y: nodes[i].y - ny * halfW });
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < n - 1; i++) {
      const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
      const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
    }
    ctx.lineTo(topPts[n - 1].x, topPts[n - 1].y);

    if (forkedTip && n >= 3) {
      // Authentic tattered/forked shinobi scarf tail V-notch
      const notchX = (nodes[n - 1].x + nodes[n - 2].x) * 0.52;
      const notchY = (nodes[n - 1].y + nodes[n - 2].y) * 0.52;
      ctx.lineTo(notchX, notchY);
    }

    ctx.lineTo(botPts[n - 1].x, botPts[n - 1].y);
    for (let i = n - 2; i >= 1; i--) {
      const mx = (botPts[i].x + botPts[i - 1].x) * 0.5;
      const my = (botPts[i].y + botPts[i - 1].y) * 0.5;
      ctx.quadraticCurveTo(botPts[i].x, botPts[i].y, mx, my);
    }
    ctx.lineTo(botPts[0].x, botPts[0].y);
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();

    // Inner fabric fold crease running down the center spine
    ctx.strokeStyle = creaseColor;
    ctx.lineWidth = Math.max(0.9, baseHalfW * 0.36);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < n - 1; i++) {
      const mx = (nodes[i].x + nodes[i + 1].x) * 0.5;
      const my = (nodes[i].y + nodes[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(nodes[i].x, nodes[i].y, mx, my);
    }
    ctx.stroke();

    // Moonlit top silk edge highlight
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < n - 1; i++) {
      const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
      const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Sculpted organic human limb / draped hakama segment with curved muscular/cloth Bezier contour
   * and optional crisscross shinobi cloth bindings (kyahan / kote).
   */
  private drawSculptedLimbSegment(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r1: number,
    r2: number,
    bulge: number,
    fill: string,
    stroke: string,
    wrapColor?: string
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const rMid = (r1 + r2) * 0.5 + bulge;

    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.quadraticCurveTo(mx + nx * rMid, my + ny * rMid, x2 + nx * r2, y2 + ny * r2);
    ctx.lineTo(x2 - nx * r2, y2 - ny * r2);
    ctx.quadraticCurveTo(mx - nx * (rMid * 0.92), my - ny * (rMid * 0.92), x1 - nx * r1, y1 - ny * r1);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.95;
    ctx.stroke();

    if (wrapColor) {
      // Authentic shinobi diagonal crisscross leg/forearm cloth wraps (kyahan / kote)
      ctx.strokeStyle = wrapColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const f of [0.3, 0.55, 0.78]) {
        const px = x1 + dx * f;
        const py = y1 + dy * f;
        const rw = r1 * (1 - f) + r2 * f;
        ctx.moveTo(px - nx * rw * 0.88 - dx * 0.06, py - ny * rw * 0.88 - dy * 0.06);
        ctx.lineTo(px + nx * rw * 0.88 + dx * 0.06, py + ny * rw * 0.88 + dy * 0.06);
      }
      ctx.stroke();
    }
  }

  /**
   * Articulated split-toe shinobi tabi foot that rotates realistically at the ankle.
   */
  private drawTabiFoot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    fill: string,
    rim: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-4, -2.5);
    ctx.quadraticCurveTo(2, -3.2, 9.5, -0.5);
    ctx.lineTo(9.2, 2.2);
    ctx.lineTo(-4.5, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Ultra-Realistic Human Shadow Shinobi Renderer:
   * - True biomechanical asymmetric running gait (computeHumanGait)
   * - 4-phase human jump & landing knee-flex shock absorption (computeHumanJumpPose)
   * - Analytical 2-bone IK knees & elbows with curved muscular/hakama limbs & articulated tabi feet
   * - 4 live multi-pass Verlet cloth ribbons (haori hem, obi sash, hachimaki headband tail, crimson muffler scarf)
   * - Dedicated poses for wall_climb, ledge_hang, bar_hang, rope_swing, land_roll, dive kick, slide kick, and all 10 weapons!
   */
  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    time: number,
    isTitle: boolean
  ): void {
    ctx.save();

    const clothAlpha = p.hiding ? (p.inShadowZone ? 0.28 : 0.52) : 0.96;

    // Layer 1 (Back cloth): Trailing dark shinobi haori hem & crimson obi waist sash
    if (p.haoriNodes && p.haoriNodes.length >= 2) {
      this.drawVerletClothRibbon(
        ctx,
        p.haoriNodes,
        5.8,
        2.2,
        '#090c12',
        'rgba(30, 41, 59, 0.55)',
        'rgba(203, 213, 225, 0.28)',
        clothAlpha * 0.94,
        true
      );
    }
    if (p.beltNodes && p.beltNodes.length >= 2) {
      this.drawVerletClothRibbon(
        ctx,
        p.beltNodes,
        3.4,
        1.1,
        '#991b1b',
        '#450a0a',
        'rgba(248, 113, 113, 0.52)',
        clothAlpha * 0.94,
        true
      );
    }

    // Layer 2 (Upper back cloth): Whipping hachimaki headband ribbon + thick crimson shinobi scarf
    if (p.headbandNodes && p.headbandNodes.length >= 2) {
      this.drawVerletClothRibbon(
        ctx,
        p.headbandNodes,
        2.2,
        0.7,
        '#b91c1c',
        '#7f1d1d',
        'rgba(252, 165, 165, 0.58)',
        clothAlpha * 0.92,
        false
      );
    }
    if (p.scarfNodes && p.scarfNodes.length >= 2) {
      this.drawVerletClothRibbon(
        ctx,
        p.scarfNodes,
        4.6,
        1.5,
        '#dc2626',
        '#7f1d1d',
        'rgba(254, 202, 202, 0.58)',
        clothAlpha,
        true
      );
    }

    const footX = p.x;
    const footY = p.y + p.h * 0.5;

    if (p.grounded) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      ctx.beginPath();
      ctx.ellipse(
        footX,
        footY + 1,
        p.sneaking || p.hiding || p.landingCompression > 0.3 ? 23 : 18,
        4.2,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    if (p.hiding) {
      ctx.globalAlpha = p.inShadowZone ? 0.26 : 0.5;
    } else if (p.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0) {
      ctx.globalAlpha = 0.48;
    }

    if (p.hiding) {
      ctx.strokeStyle = p.inShadowZone ? 'rgba(203, 213, 225, 0.45)' : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(footX, footY - 14, 25, 22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Steel blade deflect circular parry flash around ninja
    if (p.deflectFlashTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 4, 38, -1.2, 1.2);
      ctx.stroke();
      ctx.restore();
    }

    const bodyFill = p.hitFlash > 0 ? '#f8fafc' : '#040507';
    const fabricMid = p.hitFlash > 0 ? '#fecaca' : '#0b0e15';
    const rimStroke = p.hitFlash > 0 ? '#ef4444' : 'rgba(226, 232, 240, 0.34)';
    const wrapTint = p.hitFlash > 0 ? '#ef4444' : 'rgba(220, 38, 38, 0.62)';

    // Dedicated tucked forward somersault landing roll
    if (p.moveMode === 'land_roll') {
      const rollAngle = (1 - Math.max(0, p.rollTimer) / 0.28) * Math.PI * 2 * p.facing;
      ctx.translate(p.x, footY - 16);
      ctx.rotate(rollAngle);
      ctx.fillStyle = bodyFill;
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 12, -0.7, 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Transform anchor: support air flip, rope swing tilt, or standard foot anchor
    if (p.isAirFlipping) {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.airFlipAngle);
      ctx.translate(0, p.h * 0.5);
    } else if (p.moveMode === 'rope_swing') {
      ctx.translate(p.x, p.y - 12);
      ctx.rotate(-p.hangSwingAngle * 0.65);
      ctx.translate(0, p.h * 0.5 + 12);
    } else {
      ctx.translate(footX, footY);
    }
    ctx.scale(p.facing * p.scaleX, p.scaleY);

    const speedRatio = Math.min(1, Math.abs(p.vx) / 305);
    const isCrouched = p.sneaking || p.hiding || isTitle || p.dodgeTimer > 0;
    const cycle = p.walkDistance * 0.056;
    const breath = Math.sin(time * 2.8) * 1.1;
    const landFlex = p.grounded ? p.landingCompression * 11 : 0;

    // Compute authentic biomechanical human gait or 4-phase human jump kinematics
    const gait = computeHumanGait({ cycle, speedRatio, crouched: isCrouched });
    const jumpPose = computeHumanJumpPose({
      vy: p.vy,
      vxAbs: Math.abs(p.vx),
      takeoffTimer: p.jumpTakeoffTimer,
    });

    let hipY = isCrouched ? -21 : -31 + landFlex;
    let torsoLean = isCrouched ? 0.46 : 0.08 + p.landingCompression * 0.28;

    if (p.isDiveKicking) {
      torsoLean = -0.35;
      hipY = -28;
    } else if (p.isSlideKicking) {
      torsoLean = -0.7;
      hipY = -14;
    } else if (p.moveMode === 'wall_climb') {
      torsoLean = 0.08;
      hipY = -30;
    } else if (p.moveMode === 'ledge_hang' || p.moveMode === 'bar_hang' || p.moveMode === 'rope_swing') {
      torsoLean = p.hangSwingAngle * 0.32 * p.facing;
      hipY = -29;
    } else if (!p.grounded) {
      hipY = -31 + jumpPose.hipOffsetY;
      torsoLean = jumpPose.torsoPitch;
    } else if (speedRatio > 0.06) {
      hipY = (isCrouched ? -22 : -31) + gait.hipDropY + landFlex * 0.65;
      torsoLean = gait.torsoPitch + p.landingCompression * 0.2;
    }

    const torsoLen = isCrouched && p.moveMode === 'normal' ? 18.5 : 23.5;
    const midSpineX = Math.sin(torsoLean * 0.6) * (torsoLen * 0.5);
    const midSpineY = hipY - Math.cos(torsoLean * 0.6) * (torsoLen * 0.5);
    const shoulderX = Math.sin(torsoLean) * torsoLen;
    const shoulderY = hipY - Math.cos(torsoLean) * torsoLen + breath * 0.5;
    const headX = shoulderX + (p.moveMode === 'wall_climb' ? 1.5 : 2.8);
    const headY = shoulderY - 10.8 + breath * 0.25;

    // 2-Bone IK Target Foot Positions
    let lFootX = -9;
    let lFootY = 0;
    let rFootX = 10;
    let rFootY = 0;
    let lFootAngle = 0;
    let rFootAngle = 0;

    if (p.moveMode === 'wall_climb') {
      const cc = p.climbCycle;
      lFootX = 10;
      lFootY = -10 + Math.sin(cc) * 11;
      rFootX = 11;
      rFootY = -10 + Math.sin(cc + Math.PI) * 11;
      lFootAngle = -0.35;
      rFootAngle = -0.35;
    } else if (p.moveMode === 'ledge_hang') {
      const sway = Math.sin(time * 3.4) * 3;
      lFootX = 3 + sway;
      lFootY = -2;
      rFootX = 8 - sway;
      rFootY = -6;
      lFootAngle = 0.25;
      rFootAngle = 0.25;
    } else if (p.moveMode === 'bar_hang' || p.moveMode === 'rope_swing') {
      const legSwing = -p.hangSwingAngle * 24 * p.facing;
      lFootX = -5 + legSwing;
      lFootY = -3 + Math.abs(legSwing) * 0.14;
      rFootX = 6 + legSwing * 1.15;
      rFootY = -6 + Math.abs(legSwing) * 0.14;
      lFootAngle = 0.35;
      rFootAngle = 0.35;
    } else if (p.isDiveKicking) {
      lFootX = -11;
      lFootY = -13;
      rFootX = 25;
      rFootY = -3;
      rFootAngle = -0.25;
    } else if (p.isSlideKicking) {
      lFootX = -14;
      lFootY = -2;
      rFootX = 26;
      rFootY = -3;
      rFootAngle = -0.35;
    } else if (!p.grounded) {
      lFootX = jumpPose.leftFootX;
      lFootY = jumpPose.leftFootY;
      lFootAngle = jumpPose.leftFootAngle;
      rFootX = jumpPose.rightFootX;
      rFootY = jumpPose.rightFootY;
      rFootAngle = jumpPose.rightFootAngle;
    } else if (speedRatio > 0.06) {
      lFootX = gait.leftFootX;
      lFootY = gait.leftFootY;
      lFootAngle = gait.leftFootAngle;
      rFootX = gait.rightFootX;
      rFootY = gait.rightFootY;
      rFootAngle = gait.rightFootAngle;
    } else if (isCrouched || p.landingCompression > 0.35) {
      // Wide low martial arts crouch / landing absorption stance
      lFootX = -13;
      rFootX = 12;
      lFootAngle = 0.1;
    }

    // 2-Bone IK Target Hand Positions
    let frontHandX = shoulderX + 13;
    let frontHandY = shoulderY + 10 + breath * 0.4;
    let backHandX = shoulderX - 13;
    let backHandY = shoulderY + 11 - breath * 0.3;

    if (p.moveMode === 'wall_climb') {
      const cc = p.climbCycle;
      frontHandX = shoulderX + 13;
      frontHandY = shoulderY - 9 + Math.sin(cc + Math.PI) * 10;
      backHandX = shoulderX + 12;
      backHandY = shoulderY - 9 + Math.sin(cc) * 10;
    } else if (p.moveMode === 'ledge_hang') {
      frontHandX = shoulderX + 13;
      frontHandY = shoulderY - 17;
      backHandX = shoulderX + 9;
      backHandY = shoulderY - 17;
    } else if (p.moveMode === 'bar_hang') {
      const hc = p.climbCycle;
      frontHandX = shoulderX + 5 + Math.sin(hc) * 9;
      frontHandY = shoulderY - 19;
      backHandX = shoulderX - 4 - Math.sin(hc) * 9;
      backHandY = shoulderY - 19;
    } else if (p.moveMode === 'rope_swing') {
      frontHandX = shoulderX + 2;
      frontHandY = shoulderY - 19;
      backHandX = shoulderX - 1;
      backHandY = shoulderY - 14;
    } else if (p.dodgeTimer > 0) {
      frontHandX = shoulderX + 19;
      frontHandY = shoulderY - 4;
      backHandX = shoulderX - 14;
      backHandY = shoulderY + 8;
    } else if (p.attackPhase !== 'idle') {
      const isWindup = p.attackPhase === 'windup';
      const isActive = p.attackPhase === 'active';
      if (p.attackWeapon === 'gun' || p.attackWeapon === 'shotgun') {
        frontHandX = shoulderX + (isActive ? 22 : 20);
        frontHandY = shoulderY + (isActive ? -2 : 0);
        backHandX = shoulderX + 13;
        backHandY = shoulderY + 3;
      } else if (p.attackWeapon === 'katana' || p.attackWeapon === 'odachi') {
        if (isWindup) {
          frontHandX = shoulderX - 11;
          frontHandY = shoulderY - 16;
          backHandX = shoulderX - 6;
          backHandY = shoulderY - 12;
        } else if (isActive) {
          frontHandX = shoulderX + 26;
          frontHandY = shoulderY + 5;
          backHandX = shoulderX + 17;
          backHandY = shoulderY + 6;
        } else {
          frontHandX = shoulderX + 18;
          frontHandY = shoulderY + 15;
        }
      } else if (p.attackWeapon === 'knives' || p.attackWeapon === 'kunai_blade') {
        frontHandX = shoulderX + (isActive ? 25 : isWindup ? -7 : 15);
        frontHandY = shoulderY + (p.comboStep % 2 === 0 ? 1 : 9);
        backHandX = shoulderX + (isActive ? 20 : -11);
        backHandY = shoulderY + 7;
      } else if (p.attackWeapon === 'shuriken' || p.attackWeapon === 'kunai_bomb') {
        frontHandX = shoulderX + (isActive ? 24 : -9);
        frontHandY = shoulderY - 2;
      } else {
        if (p.attackWeapon === 'knuckles' && p.comboStep === 2 && isActive) {
          rFootX = 25;
          rFootY = -22;
          rFootAngle = -0.35;
        }
        frontHandX = shoulderX + (isActive ? 25 : -4);
        frontHandY = shoulderY + (p.comboStep === 2 ? -8 : 2);
      }
    } else if (p.grabAnimTimer > 0) {
      frontHandX = shoulderX + 16;
      frontHandY = hipY + 14;
    } else if (!p.grounded) {
      frontHandX = shoulderX + jumpPose.frontHandX;
      frontHandY = shoulderY + jumpPose.frontHandY;
      backHandX = shoulderX + jumpPose.backHandX;
      backHandY = shoulderY + jumpPose.backHandY;
    } else if (p.landingCompression > 0.55) {
      // One hand braces downward toward earth on heavy human ninja landing!
      frontHandX = shoulderX + 13;
      frontHandY = hipY + 15;
      backHandX = shoulderX - 15;
      backHandY = shoulderY + 5;
    } else if (speedRatio > 0.08) {
      frontHandX = shoulderX + gait.frontArmSwingX;
      frontHandY = shoulderY + gait.frontArmSwingY;
      backHandX = shoulderX + gait.backArmSwingX;
      backHandY = shoulderY + gait.backArmSwingY;
    }

    const drawIKLeg = (
      hipX: number,
      targetX: number,
      targetY: number,
      footAngle: number,
      isFront: boolean
    ) => {
      const ik = solveTwoBoneIK({
        rootX: hipX,
        rootY: hipY,
        targetX,
        targetY,
        len1: 16.8,
        len2: 16.8,
        bendDir: 1,
      });
      const legFill = isFront ? bodyFill : '#07090e';
      // Draped pleated hakama thigh
      this.drawSculptedLimbSegment(
        ctx,
        hipX,
        hipY,
        ik.jointX,
        ik.jointY,
        isFront ? 6.9 : 6.4,
        isFront ? 4.8 : 4.5,
        1.6,
        legFill,
        rimStroke
      );
      // Muscular calf with authentic shinobi kyahan leg wraps
      this.drawSculptedLimbSegment(
        ctx,
        ik.jointX,
        ik.jointY,
        ik.endX,
        ik.endY,
        isFront ? 4.3 : 4.0,
        2.5,
        0.9,
        legFill,
        rimStroke,
        wrapTint
      );
      // Articulated split-toe tabi foot
      this.drawTabiFoot(ctx, ik.endX, ik.endY, footAngle, legFill, rimStroke);
    };

    const drawIKArm = (
      shX: number,
      shY: number,
      targetX: number,
      targetY: number,
      bendDir: 1 | -1,
      isFront: boolean
    ) => {
      const ik = solveTwoBoneIK({
        rootX: shX,
        rootY: shY,
        targetX,
        targetY,
        len1: 13.8,
        len2: 13.2,
        bendDir,
      });
      const armFill = isFront ? bodyFill : '#07090e';
      // Rounded deltoid & muscular bicep
      this.drawSculptedLimbSegment(
        ctx,
        shX,
        shY,
        ik.jointX,
        ik.jointY,
        isFront ? 4.4 : 4.0,
        3.2,
        0.65,
        armFill,
        rimStroke
      );
      // Tapered forearm with wrapped shinobi kote bracer
      this.drawSculptedLimbSegment(
        ctx,
        ik.jointX,
        ik.jointY,
        ik.endX,
        ik.endY,
        3.1,
        2.2,
        0.45,
        armFill,
        rimStroke,
        'rgba(203, 213, 225, 0.34)'
      );
      // Clenched fist / hand
      ctx.fillStyle = armFill;
      ctx.beginPath();
      ctx.arc(ik.endX, ik.endY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return ik;
    };

    const armBend: 1 | -1 =
      p.moveMode === 'wall_climb' || p.moveMode === 'ledge_hang' || p.moveMode === 'bar_hang'
        ? 1
        : -1;

    // Back katana scabbard (saya) strapped diagonally across back with crimson sageo cord
    ctx.strokeStyle = '#151b26';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 16, shoulderY - 10);
    ctx.lineTo(-10, hipY + 13);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 16, shoulderY - 10);
    ctx.lineTo(shoulderX - 10, shoulderY - 3);
    ctx.stroke();

    // Back arm & back leg
    drawIKArm(shoulderX - 1.5, shoulderY + 2, backHandX, backHandY, armBend, false);
    drawIKLeg(-1.5, lFootX, lFootY, lFootAngle, false);

    // Multi-segment sculpted shinobi torso (curved chest, tapered waist, draped haori skirt)
    ctx.beginPath();
    ctx.moveTo(shoulderX - 11.5, shoulderY - 2.5);
    ctx.quadraticCurveTo(shoulderX, shoulderY - 5, shoulderX + 11.5, shoulderY - 2.5);
    ctx.quadraticCurveTo(midSpineX + 9, midSpineY, 7.5, hipY + 1);
    ctx.lineTo(12, hipY + 11);
    ctx.quadraticCurveTo(0, hipY + 7.5, -12, hipY + 11);
    ctx.lineTo(-7.5, hipY + 1);
    ctx.quadraticCurveTo(midSpineX - 9, midSpineY, shoulderX - 11.5, shoulderY - 2.5);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Layered shinobi gi lapel (V-wrap) + crossed chest utility strap + crimson obi sash
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 6.5, shoulderY - 1);
    ctx.lineTo(5.5, hipY + 1);
    ctx.moveTo(shoulderX + 6.5, shoulderY - 1);
    ctx.lineTo(-3.5, midSpineY + 4);
    ctx.stroke();

    // Wrapped crimson obi waist belt + front knot fold
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-8.2, hipY - 0.5, 16.4, 3.8);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(-8.2, hipY + 2.2, 16.4, 1.3);

    // Front leg
    drawIKLeg(1.5, rFootX, rFootY, rFootAngle, true);

    // Draped crimson neck muffler collar wrapping shoulders & chin base
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.ellipse(shoulderX + 1.5, shoulderY - 2.5, 9.5, 4.4, torsoLean * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 202, 202, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Sculpted Anatomical Shinobi Head + Fukumen Hood & Menpo Face-Mask Contour
    ctx.beginPath();
    ctx.moveTo(headX - 8.4, headY - 2.5);
    ctx.quadraticCurveTo(headX - 7.5, headY - 11, headX + 1.2, headY - 10.6);
    ctx.quadraticCurveTo(headX + 9.4, headY - 8.6, headX + 9.4, headY - 1);
    ctx.lineTo(headX + 7.2, headY + 7.2);
    ctx.lineTo(headX - 3.8, headY + 8.2);
    ctx.quadraticCurveTo(headX - 10.2, headY + 3.5, headX - 8.4, headY - 2.5);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Subtle fabric mask bridge highlight across lower face (fukumen)
    ctx.fillStyle = fabricMid;
    ctx.beginPath();
    ctx.moveTo(headX + 1, headY + 1.2);
    ctx.lineTo(headX + 8.6, headY + 0.8);
    ctx.lineTo(headX + 7, headY + 6.5);
    ctx.lineTo(headX - 2, headY + 6.8);
    ctx.closePath();
    ctx.fill();

    // Crimson hachimaki headband wrap + metal shinobi forehead guard plate
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(headX - 8.8, headY - 3.2);
    ctx.lineTo(headX + 8.8, headY - 3.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(203, 213, 225, 0.52)';
    ctx.fillRect(headX + 2.5, headY - 4.4, 5.2, 2.2);

    // Focused narrow shinobi eye slit
    ctx.fillStyle =
      p.deflectFlashTimer > 0 ? '#fef08a' : p.attackPhase === 'active' ? '#ef4444' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(headX + 2.2, headY - 1.2);
    ctx.lineTo(headX + 8.0, headY - 2.3);
    ctx.lineTo(headX + 7.2, headY + 0.7);
    ctx.lineTo(headX + 2.5, headY + 0.6);
    ctx.closePath();
    ctx.fill();

    // Front arm IK + Equipped weapon in hand (hidden when climbing/hanging hands are busy)
    const frontIK = drawIKArm(shoulderX + 1.5, shoulderY + 2, frontHandX, frontHandY, armBend, true);
    if (p.moveMode === 'normal') {
      this.drawEquippedWeaponInHand(ctx, p.equippedWeapon, frontIK.endX, frontIK.endY, p.attackPhase);
    }

    ctx.restore();
  }

  private drawEquippedWeaponInHand(
    ctx: CanvasRenderingContext2D,
    weaponId: WeaponId,
    hx: number,
    hy: number,
    phase: PlayerState['attackPhase']
  ): void {
    ctx.save();
    ctx.translate(hx, hy);
    if (weaponId === 'katana' || weaponId === 'odachi') {
      const isOdachi = weaponId === 'odachi';
      const ang = phase === 'windup' ? -1.75 : phase === 'active' ? 0.35 : -0.42;
      ctx.rotate(ang);
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = isOdachi ? 3.5 : 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(isOdachi ? 30 : 22, -2, isOdachi ? 58 : 42, -9);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(isOdachi ? 50 : 36, -6);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 5);
      ctx.stroke();
    } else if (weaponId === 'knives' || weaponId === 'kunai_blade') {
      ctx.rotate(phase === 'active' ? 0.12 : -0.58);
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.moveTo(0, -2.2);
      ctx.lineTo(weaponId === 'kunai_blade' ? 24 : 18, 0);
      ctx.lineTo(0, 2.8);
      ctx.closePath();
      ctx.fill();
      if (weaponId === 'kunai_blade') {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(6, -3);
        ctx.moveTo(0, 5);
        ctx.lineTo(6, 3);
        ctx.stroke();
      }
    } else if (weaponId === 'nunchaku') {
      ctx.rotate(phase === 'active' ? 1.4 : 0.4);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 4);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(14, 4);
      ctx.lineTo(20, 10);
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(20, 10);
      ctx.lineTo(31, 4);
      ctx.stroke();
    } else if (weaponId === 'gun' || weaponId === 'shotgun') {
      const isShotgun = weaponId === 'shotgun';
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-3, -3.5, isShotgun ? 28 : 18, isShotgun ? 6 : 5);
      ctx.strokeRect(-3, -3.5, isShotgun ? 28 : 18, isShotgun ? 6 : 5);
      ctx.fillRect(-3, 1, 5, 7);
      if (phase === 'active') {
        const fx = isShotgun ? 25 : 16;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(fx, -1);
        ctx.lineTo(fx + (isShotgun ? 20 : 13), -6);
        ctx.lineTo(fx + 8, -1);
        ctx.lineTo(fx + (isShotgun ? 24 : 15), 1);
        ctx.lineTo(fx + 8, 2);
        ctx.lineTo(fx + (isShotgun ? 18 : 12), 7);
        ctx.lineTo(fx, 1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (weaponId === 'shuriken' || weaponId === 'kunai_bomb') {
      ctx.fillStyle = weaponId === 'kunai_bomb' ? '#f97316' : '#e5e7eb';
      ctx.beginPath();
      ctx.arc(3, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#d1d5db';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(2, 0, 4.2, -1.2, 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Ultra-Realistic Rival Shinobi & Shadow Warlord Renderer:
   * - True live Verlet cloth ribbons (neck scarf + flowing shinobi cloak/war-sash)
   * - Biomechanical human running gait, agile mid-air leap poses, knee-flex landing compression,
   *   and full-body lunge weight shifts during attacks!
   * - Authentic masked shinobi anatomy across all 5 rival ninja clans (Ronin Shinobi,
   *   Kage Shield Warden, Nightstalker Sniper, Phantom Assassin, Grand Shadow Shogun).
   */
  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
    ctx.save();
    const footX = e.x;
    const footY = e.y + e.h * 0.5;
    const koAlpha = e.state === 'ko' ? Math.max(0, e.koTimer / 0.55) : 1;

    if (e.kind === 'marksman' && e.state === 'telegraph') {
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y - 8);
      ctx.lineTo(e.sightTargetX, e.sightTargetY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // World-space live Verlet cloth ribbons (cloak/sash + shinobi scarf) drawn behind rival ninja!
    if (e.state !== 'ko') {
      if (e.cloakNodes && e.cloakNodes.length >= 2) {
        const isWideCloak = e.isBoss || e.kind === 'marksman' || e.kind === 'assassin';
        this.drawVerletClothRibbon(
          ctx,
          e.cloakNodes,
          e.isBoss ? 11.5 : isWideCloak ? 7.5 : 4.6,
          e.isBoss ? 4.8 : isWideCloak ? 2.6 : 1.5,
          e.isBoss ? '#1f0a0e' : '#0b0e16',
          e.isBoss ? '#450a0a' : '#1e293b',
          e.isBoss ? 'rgba(248, 113, 113, 0.45)' : 'rgba(148, 163, 184, 0.34)',
          0.95,
          true
        );
      }
      if (e.scarfNodes && e.scarfNodes.length >= 2) {
        const scarfFill =
          e.isBoss || e.kind === 'assassin'
            ? '#b91c1c'
            : e.kind === 'marksman'
            ? '#334155'
            : '#7f1d1d';
        const scarfRim =
          e.isBoss || e.kind === 'assassin'
            ? 'rgba(252, 165, 165, 0.5)'
            : 'rgba(203, 213, 225, 0.36)';
        this.drawVerletClothRibbon(
          ctx,
          e.scarfNodes,
          e.isBoss ? 4.8 : 3.6,
          1.2,
          scarfFill,
          '#111318',
          scarfRim,
          0.95,
          true
        );
      }
    }

    if (e.state === 'ko') {
      ctx.globalAlpha = koAlpha;
    }

    if (e.grounded && e.state !== 'ko') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 1, e.isBoss ? 24 : 17, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(footX, footY);
    if (e.state === 'ko') ctx.rotate(e.koRotation);
    ctx.scale(e.facing, 1);

    const scale = e.isBoss ? 1.24 : 1.0;
    ctx.scale(scale, scale);

    const bodyFill = e.hitFlash > 0 ? '#f8fafc' : '#06080c';
    const backFill = e.hitFlash > 0 ? '#e2e8f0' : '#0a0d14';
    const rim =
      e.hitFlash > 0
        ? '#ef4444'
        : e.state === 'stagger'
        ? '#fef08a'
        : e.isBoss
        ? 'rgba(239, 68, 68, 0.62)'
        : 'rgba(203, 213, 225, 0.32)';
    const wrapColor =
      e.isBoss || e.kind === 'assassin' ? 'rgba(220, 38, 38, 0.58)' : 'rgba(148, 163, 184, 0.36)';

    const speedRatio = Math.min(1, Math.abs(e.vx) / 210);
    const breath = Math.sin(time * 2.6 + e.x * 0.02) * 1.1;
    const landFlex = e.grounded ? e.landingCompression * 10 : 0;
    const isCrouched = e.kind === 'assassin' || e.state === 'telegraph';

    const gait = computeHumanGait({
      cycle: e.walkCycle,
      speedRatio,
      crouched: isCrouched && speedRatio > 0.1,
    });
    const jumpPose = computeHumanJumpPose({
      vy: e.vy,
      vxAbs: Math.abs(e.vx),
      takeoffTimer: e.vy < -430 ? 0.1 : 0,
    });

    let hipY = -31 + landFlex;
    let torsoLean = 0.1 + e.landingCompression * 0.22;
    let lFootX = -10;
    let lFootY = 0;
    let lFootAngle = 0;
    let rFootX = 10;
    let rFootY = 0;
    let rFootAngle = 0;

    if (!e.grounded) {
      hipY = -31 + jumpPose.hipOffsetY;
      torsoLean = jumpPose.torsoPitch;
      lFootX = jumpPose.leftFootX;
      lFootY = jumpPose.leftFootY;
      lFootAngle = jumpPose.leftFootAngle;
      rFootX = jumpPose.rightFootX;
      rFootY = jumpPose.rightFootY;
      rFootAngle = jumpPose.rightFootAngle;
    } else if (e.state === 'telegraph') {
      // Coiled human anticipation stance (weight shifts back, front knee bent)
      hipY = -27 + landFlex * 0.5;
      torsoLean = -0.14;
      lFootX = -13;
      rFootX = 11;
    } else if (e.state === 'attack') {
      // Explosive human sword lunge stance (rear leg braced straight, deep forward lunge)
      hipY = -26;
      torsoLean = 0.44;
      lFootX = -17;
      lFootAngle = 0.35;
      rFootX = 16;
    } else if (e.state === 'stagger') {
      hipY = -29;
      torsoLean = -0.32;
      lFootX = -12;
      rFootX = 8;
    } else if (speedRatio > 0.06) {
      hipY = (isCrouched ? -25 : -31) + gait.hipDropY + landFlex * 0.5;
      torsoLean = gait.torsoPitch;
      lFootX = gait.leftFootX;
      lFootY = gait.leftFootY;
      lFootAngle = gait.leftFootAngle;
      rFootX = gait.rightFootX;
      rFootY = gait.rightFootY;
      rFootAngle = gait.rightFootAngle;
    }

    const torsoLen = 23.5;
    const midX = Math.sin(torsoLean * 0.55) * (torsoLen * 0.5);
    const midY = hipY - Math.cos(torsoLean * 0.55) * (torsoLen * 0.5);
    const shX = Math.sin(torsoLean) * torsoLen;
    const shY = hipY - Math.cos(torsoLean) * torsoLen + breath * 0.45;
    const headX = shX + 1.8;
    const headY = shY - 10.6;

    const drawEnemyIKLeg = (
      hipX: number,
      fx: number,
      fy: number,
      footAng: number,
      isFront: boolean
    ) => {
      const ik = solveTwoBoneIK({
        rootX: hipX,
        rootY: hipY,
        targetX: fx,
        targetY: fy,
        len1: 16.8,
        len2: 16.8,
        bendDir: 1,
      });
      const fill = isFront ? bodyFill : backFill;
      this.drawSculptedLimbSegment(
        ctx,
        hipX,
        hipY,
        ik.jointX,
        ik.jointY,
        isFront ? 6.8 : 6.3,
        4.8,
        1.5,
        fill,
        rim
      );
      this.drawSculptedLimbSegment(
        ctx,
        ik.jointX,
        ik.jointY,
        ik.endX,
        ik.endY,
        4.4,
        2.6,
        0.9,
        fill,
        rim,
        wrapColor
      );
      this.drawTabiFoot(ctx, ik.endX, ik.endY, footAng, fill, rim);
    };

    const drawEnemyIKArm = (
      rootX: number,
      rootY: number,
      tx: number,
      ty: number,
      isFront: boolean
    ) => {
      const ik = solveTwoBoneIK({
        rootX,
        rootY,
        targetX: tx,
        targetY: ty,
        len1: 13.2,
        len2: 12.6,
        bendDir: -1,
      });
      const fill = isFront ? bodyFill : backFill;
      this.drawSculptedLimbSegment(ctx, rootX, rootY, ik.jointX, ik.jointY, 4.4, 3.3, 0.6, fill, rim);
      this.drawSculptedLimbSegment(
        ctx,
        ik.jointX,
        ik.jointY,
        ik.endX,
        ik.endY,
        3.2,
        2.3,
        0.4,
        fill,
        rim,
        'rgba(203, 213, 225, 0.28)'
      );
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(ik.endX, ik.endY, 2.4, 0, Math.PI * 2);
      ctx.fill();
      return ik;
    };

    // Back arm target + Back leg
    const backHandX =
      e.state === 'telegraph'
        ? shX - 10
        : e.state === 'attack'
        ? shX + 10
        : !e.grounded
        ? shX + jumpPose.backHandX
        : shX + (speedRatio > 0.08 ? gait.backArmSwingX : -11);
    const backHandY =
      e.state === 'telegraph'
        ? shY - 8
        : e.state === 'attack'
        ? shY + 6
        : !e.grounded
        ? shY + jumpPose.backHandY
        : shY + (speedRatio > 0.08 ? gait.backArmSwingY : 10);

    drawEnemyIKArm(shX - 2, shY + 2, backHandX, backHandY, false);
    drawEnemyIKLeg(-2, lFootX, lFootY, lFootAngle, false);

    // Sculpted Athletic Rival Shinobi Torso with layered lamellar chest armor & split kusazuri
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(shX - 11.5, shY - 2);
    ctx.quadraticCurveTo(shX, shY - 5, shX + 11.5, shY - 2);
    ctx.quadraticCurveTo(midX + 9, midY, 7.5, hipY + 1);
    ctx.lineTo(12.5, hipY + 12);
    ctx.quadraticCurveTo(2, hipY + 7.5, -12.5, hipY + 12);
    ctx.lineTo(-7.5, hipY + 1);
    ctx.quadraticCurveTo(midX - 9, midY, shX - 11.5, shY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horizontal lamellar breastplate ribs / shinobi harness
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(shX - 8, shY + 5);
    ctx.lineTo(shX + 8, shY + 5);
    ctx.moveTo(midX - 7, midY + 2);
    ctx.lineTo(midX + 7, midY + 2);
    ctx.stroke();

    // Layered shoulder armor sode pauldron (back shoulder)
    ctx.fillStyle = e.isBoss ? '#220b0f' : '#10141e';
    ctx.beginPath();
    ctx.moveTo(shX - 15, shY);
    ctx.lineTo(shX - 6, shY - 4);
    ctx.lineTo(shX - 6.5, shY + 8);
    ctx.lineTo(shX - 15, shY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson/slate shinobi waist obi sash
    ctx.fillStyle = e.isBoss || e.kind === 'assassin' ? '#dc2626' : '#7f1d1d';
    ctx.fillRect(-7.8, hipY - 0.5, 15.6, 3.4);

    // Front leg
    drawEnemyIKLeg(2, rFootX, rFootY, rFootAngle, true);

    // Wrapped shinobi neck scarf collar
    ctx.fillStyle = e.isBoss || e.kind === 'assassin' ? '#991b1b' : '#1e293b';
    ctx.beginPath();
    ctx.ellipse(shX + 1, shY - 2, 9, 4, torsoLean * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Anatomical Masked Shinobi Head (Fukumen Hood + Jaw Contour)
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(headX - 8.2, headY - 2.5);
    ctx.quadraticCurveTo(headX - 7, headY - 10.6, headX + 1, headY - 10.2);
    ctx.quadraticCurveTo(headX + 9, headY - 8.2, headX + 9, headY - 1);
    ctx.lineTo(headX + 6.8, headY + 7);
    ctx.lineTo(headX - 3.6, headY + 7.8);
    ctx.quadraticCurveTo(headX - 9.8, headY + 3, headX - 8.2, headY - 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Distinct Rival Shinobi Clan Headgear
    if (e.kind === 'ronin') {
      // Woven shadow kasa hat over shinobi hood
      ctx.beginPath();
      ctx.moveTo(headX - 22, headY - 2);
      ctx.quadraticCurveTo(headX, headY - 18, headX + 22, headY - 2);
      ctx.closePath();
      ctx.fillStyle = bodyFill;
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'marksman') {
      // Pointed Nightstalker shinobi cowl hood & crimson headband
      ctx.beginPath();
      ctx.moveTo(headX - 11, headY - 1);
      ctx.lineTo(headX - 15, headY - 8);
      ctx.quadraticCurveTo(headX, headY - 14, headX + 9, headY - 4);
      ctx.closePath();
      ctx.fillStyle = '#0d111a';
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'boss') {
      // Horned Shadow Shogun Kabuto helmet + crescent crimson kuwagata horns
      ctx.beginPath();
      ctx.moveTo(headX - 15, headY - 2);
      ctx.lineTo(headX, headY - 16);
      ctx.lineTo(headX + 15, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(headX, headY - 12);
      ctx.lineTo(headX - 16, headY - 26);
      ctx.moveTo(headX, headY - 12);
      ctx.lineTo(headX + 16, headY - 26);
      ctx.stroke();
    } else if (e.kind === 'assassin') {
      // Sleek Phantom Kunoichi horned demon mask & crimson headband
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(headX - 8, headY - 3);
      ctx.lineTo(headX + 8, headY - 3);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(headX - 3, headY - 8);
      ctx.lineTo(headX - 9, headY - 16);
      ctx.moveTo(headX + 3, headY - 8);
      ctx.lineTo(headX + 9, headY - 16);
      ctx.stroke();
    } else if (e.kind === 'shield') {
      // Armored Iron Warden Kabuto crest
      ctx.fillStyle = '#141923';
      ctx.beginPath();
      ctx.moveTo(headX - 10, headY - 3);
      ctx.lineTo(headX + 10, headY - 3);
      ctx.lineTo(headX + 6, headY - 11);
      ctx.lineTo(headX - 6, headY - 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing Rival Shinobi Eye Slit
    ctx.fillStyle =
      e.state === 'stagger'
        ? '#fef08a'
        : e.state === 'telegraph' || e.state === 'attack'
        ? '#ef4444'
        : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(headX + 2.2, headY - 1.2);
    ctx.lineTo(headX + 7.6, headY - 2.1);
    ctx.lineTo(headX + 6.8, headY + 0.7);
    ctx.lineTo(headX + 2.4, headY + 0.6);
    ctx.closePath();
    ctx.fill();

    // Front 2-Bone IK Weapon Arm
    const handX =
      e.state === 'telegraph'
        ? shX - 6
        : e.state === 'attack'
        ? shX + 22
        : !e.grounded
        ? shX + jumpPose.frontHandX
        : shX + 12;
    const handY =
      e.state === 'telegraph'
        ? shY - 10
        : e.state === 'attack'
        ? shY + 6
        : !e.grounded
        ? shY + jumpPose.frontHandY
        : shY + 8;
    const frontArm = drawEnemyIKArm(shX + 2, shY + 2, handX, handY, true);

    // Weapon / Shield anchored directly to IK front hand!
    if (e.kind === 'shield') {
      ctx.fillStyle = '#111622';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(frontArm.endX - 2, shY - 7);
      ctx.lineTo(frontArm.endX + 10, shY - 4);
      ctx.lineTo(frontArm.endX + 9, hipY + 18);
      ctx.lineTo(frontArm.endX - 2, hipY + 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(frontArm.endX + 1, shY + 8, 4, 15);
    } else if (e.kind === 'marksman') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(frontArm.endX - 8, frontArm.endY);
      ctx.lineTo(frontArm.endX + 20, frontArm.endY);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(frontArm.endX + 8, frontArm.endY - 5);
      ctx.lineTo(frontArm.endX + 8, frontArm.endY + 5);
      ctx.stroke();
    } else {
      ctx.strokeStyle = e.state === 'telegraph' ? '#ef4444' : '#e2e8f0';
      ctx.lineWidth = e.isBoss ? 3.8 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(frontArm.endX, frontArm.endY);
      if (e.state === 'telegraph') {
        ctx.quadraticCurveTo(frontArm.endX - 10, frontArm.endY - 18, frontArm.endX - 18, frontArm.endY - 34);
      } else if (e.state === 'attack') {
        ctx.quadraticCurveTo(frontArm.endX + 18, frontArm.endY + 2, frontArm.endX + (e.isBoss ? 46 : 34), frontArm.endY + 10);
      } else {
        ctx.quadraticCurveTo(frontArm.endX + 12, frontArm.endY - 4, frontArm.endX + (e.isBoss ? 34 : 24), frontArm.endY - 14);
      }
      ctx.stroke();
    }

    // Crimson attack telegraph cross-gleam
    if (e.state === 'telegraph') {
      const pulse = 1 + Math.sin(time * 36) * 0.28;
      ctx.save();
      ctx.translate(headX + 6, headY - 20);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    if (e.state !== 'ko' && !e.isBoss && e.hp < e.maxHp) {
      const bw = 40;
      const bx = e.x - bw * 0.5;
      const by = e.y - e.h * 0.5 - 20;
      ctx.fillStyle = 'rgba(6, 7, 9, 0.85)';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
  }

  private drawSlashArcs(ctx: CanvasRenderingContext2D, arcs: SlashArc[]): void {
    for (const a of arcs) {
      const t = 1 - a.timer / a.duration;
      const alpha = Math.max(0, 1 - t * 1.08);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.scale(a.facing, 1);
      ctx.globalAlpha = alpha;

      if (a.isKick) {
        // Ground Land-Kick concussion crescent
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 5 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.ellipse(0, 6, a.range * (0.4 + t * 0.65), 14, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (a.weaponId === 'katana' || a.weaponId === 'odachi') {
        // Multi-layered tapered steel crescent slash ribbon (outer crimson mist -> ink steel -> white-hot edge)
        const heavy = a.weaponId === 'odachi';
        const r = a.range * 0.76;
        const startA = -1.3 + t * 0.35;
        const endA = 1.05;
        const thick = (heavy ? 22 : 14) * (1 - t * 0.55);

        ctx.beginPath();
        ctx.arc(8, -2, r, startA, endA, false);
        ctx.arc(8, -2, Math.max(8, r - thick), endA, startA, true);
        ctx.closePath();
        ctx.fillStyle = a.isStealthCrit || heavy ? 'rgba(239, 68, 68, 0.85)' : 'rgba(220, 38, 38, 0.72)';
        ctx.fill();

        // Dark ink inner blade trail
        ctx.beginPath();
        ctx.arc(8, -2, r - 2, startA + 0.12, endA - 0.05, false);
        ctx.arc(8, -2, Math.max(8, r - thick * 0.52), endA - 0.05, startA + 0.12, true);
        ctx.closePath();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fill();

        // Razor white-hot leading steel gleam
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (heavy ? 4.4 : 3.0) * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(8, -2, r + 1, startA + 0.15, endA);
        ctx.stroke();
      } else if (a.weaponId === 'nunchaku') {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
        ctx.lineWidth = 8 * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(0, -2, a.range * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.6 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(0, -2, a.range * 0.74, t * 4, t * 4 + Math.PI * 1.4);
        ctx.stroke();
      } else if (a.weaponId === 'knives' || a.weaponId === 'kunai_blade') {
        // Dual razor cross-slash ribbons with crimson edge
        ctx.strokeStyle = a.isStealthCrit ? '#ef4444' : 'rgba(220, 38, 38, 0.78)';
        ctx.lineWidth = 6.5 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(4, -24);
        ctx.lineTo(a.range * 0.94, 15);
        ctx.moveTo(6, 17);
        ctx.lineTo(a.range * 0.9, -21);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4 * (1 - t * 0.4);
        ctx.beginPath();
        ctx.moveTo(6, -24);
        ctx.lineTo(a.range * 0.92, 14);
        ctx.moveTo(8, 16);
        ctx.lineTo(a.range * 0.88, -20);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 4.8 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(12, 0, a.range * 0.65, -0.78, 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawMuzzleFlashes(ctx: CanvasRenderingContext2D, flashes: MuzzleFlash[]): void {
    for (const mf of flashes) {
      const ratio = Math.max(0, mf.life / mf.maxLife);
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.scale(mf.facing * mf.scale * (0.7 + ratio * 0.45), mf.scale * (0.7 + ratio * 0.45));
      ctx.globalAlpha = Math.min(1, ratio * 1.4);

      const isShotgun = mf.weaponId === 'shotgun';
      const coneLen = isShotgun ? 44 : 28;
      const coneSpread = isShotgun ? 18 : 10;

      // Outer crimson/orange supersonic blast cone
      ctx.fillStyle = 'rgba(249, 115, 22, 0.82)';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(coneLen, -coneSpread);
      ctx.lineTo(coneLen * 0.72, -3);
      ctx.lineTo(coneLen * 1.25, 0);
      ctx.lineTo(coneLen * 0.72, 3);
      ctx.lineTo(coneLen, coneSpread);
      ctx.lineTo(0, 3);
      ctx.closePath();
      ctx.fill();

      // Mid bright yellow star flash
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(coneLen * 0.65, -coneSpread * 0.55);
      ctx.lineTo(coneLen * 0.9, 0);
      ctx.lineTo(coneLen * 0.65, coneSpread * 0.55);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();

      // White-hot ignition core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(5, 0, isShotgun ? 9 : 6, isShotgun ? 5.5 : 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShellCasings(ctx: CanvasRenderingContext2D, casings: ShellCasing[]): void {
    for (const c of casings) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (c.life / c.maxLife) * 2.2);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-3.2, -1.2, 6.4, 2.4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-3.2, -1.2, 2.0, 2.4);
      ctx.restore();
    }
  }

  private drawShockwaveRings(ctx: CanvasRenderingContext2D, rings: ShockwaveRing[]): void {
    for (const r of rings) {
      const ratio = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * ratio);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[]): void {
    for (const pr of projectiles) {
      if (pr.weaponId === 'gun' || pr.weaponId === 'shotgun') {
        // High-velocity ballistic tracer streak using real frame prevX/prevY displacement
        const dx = pr.x - pr.prevX;
        const dy = pr.y - pr.prevY;
        const len = Math.hypot(dx, dy);
        const tailScale = len > 4 ? Math.max(1.8, 34 / len) : 0;
        const tx = len > 4 ? pr.x - dx * tailScale : pr.x - Math.sign(pr.vx || 1) * 28;
        const ty = len > 4 ? pr.y - dy * tailScale : pr.y;

        ctx.save();
        ctx.strokeStyle = pr.weaponId === 'shotgun' ? 'rgba(251, 146, 60, 0.88)' : 'rgba(254, 240, 138, 0.92)';
        ctx.lineWidth = pr.weaponId === 'shotgun' ? 2.6 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(pr.x, pr.y);
        ctx.stroke();

        // White-hot supersonic slug tip
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.weaponId === 'shotgun' ? 2.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (pr.weaponId === 'enemy_bolt') {
        const dx = pr.x - pr.prevX;
        const dy = pr.y - pr.prevY;
        const len = Math.hypot(dx, dy);
        const tx = len > 2 ? pr.x - (dx / len) * 26 : pr.x - Math.sign(pr.vx || 1) * 22;
        const ty = len > 2 ? pr.y - (dy / len) * 26 : pr.y;
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(pr.x, pr.y);
        ctx.stroke();
        ctx.fillStyle = '#fecaca';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (pr.weaponId === 'kunai_bomb') {
        const ang = Math.atan2(pr.vy, pr.vx);
        ctx.rotate(ang);
        // Burning orange fuse ember behind kunai
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-11, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-9, -3.5);
        ctx.lineTo(12, 0);
        ctx.lineTo(-9, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (pr.weaponId === 'shuriken') {
        // Motion-blur spin ring + spinning steel star
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(pr.rotation);
        ctx.fillStyle = '#e5e7eb';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * 8.5, Math.sin(a) * 8.5);
          ctx.lineTo(Math.cos(a + 0.5) * 2.5, Math.sin(a + 0.5) * 2.5);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
    const items = pool.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
    for (const ft of texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
