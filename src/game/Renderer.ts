import { COLORS, GAME_CONFIG } from './config';
import { VirtualStick } from './Input';
import { GamePools, PooledShockwave } from './ObjectPool';
import { EnemyType, GameScreen } from './types';

export interface RenderEnemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  slowTimer: number;
  rot: number;
  phase: number;
  // Sniper telegraph
  sniperCharge: number; // 0..1 when locking red laser
  sniperAngle: number;
  // Boss
  bossPhase: 1 | 2;
}

export interface RenderTelegraph {
  type: EnemyType;
  x: number;
  y: number;
  progress: number; // 0..1
}

export interface RenderAfterimage {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface RenderPlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  shield: number;
  maxShield: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldownFrac: number;
  muzzleFlash: number;
  weaponColor: string;
  overdriveActive: boolean;
  overdriveTimeLeft: number;
  droneCount: number;
  droneAngle: number;
  recoil: number;
}

export interface RenderState {
  width: number;
  height: number;
  time: number;
  screen: GameScreen;
  shakeX: number;
  shakeY: number;
  player: RenderPlayer;
  enemies: RenderEnemy[];
  telegraphs: RenderTelegraph[];
  afterimages: RenderAfterimage[];
  pools: GamePools;
  moveStick: VirtualStick;
  aimStick: VirtualStick;
  isTouchDevice: boolean;
  mouseX: number;
  mouseY: number;
  damageFlash: number;
}

export class GameRenderer {
  private readonly dust: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    alpha: number;
    color: string;
  }> = [];

  constructor() {
    for (let i = 0; i < 42; i++) {
      this.dust.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.015,
        vy: (Math.random() - 0.5) * 0.015,
        size: 1 + Math.random() * 1.8,
        alpha: 0.14 + Math.random() * 0.34,
        color: Math.random() < 0.7 ? COLORS.cyan : COLORS.magenta,
      });
    }
  }

  public render(ctx: CanvasRenderingContext2D, state: RenderState, dt: number): void {
    const { width: w, height: h } = state;

    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);

    // 1. Deep cyberpunk gradient backdrop + reactive rippling grid
    this.drawBackdrop(ctx, w, h, state);
    this.drawReactiveGrid(ctx, w, h, state);
    this.drawDust(ctx, w, h, dt);
    this.drawArenaBorder(ctx, w, h, state);

    // 2. Sniper laser sightlines underneath bullets
    this.drawSniperLasers(ctx, state.enemies, w, h);

    // 3. Pickups (XP gems, Neon Shards, Health cells)
    this.drawPickups(ctx, state.pools, state.time);

    // 4. Spawn telegraphs & Afterimages
    this.drawTelegraphs(ctx, state.telegraphs);
    this.drawAfterimages(ctx, state.afterimages);

    // 5. Overdrive piercing hyper-beam (dramatic additive pass)
    if (state.player.overdriveActive && state.screen === GameScreen.PLAYING) {
      this.drawOverdriveBeam(ctx, state.player, state.time);
    }

    // 6. Enemies & Player
    this.drawEnemies(ctx, state.enemies, state.time);
    if (state.screen !== GameScreen.GAME_OVER) {
      this.drawPlayer(ctx, state.player, state.time);
      if (state.player.droneCount > 0) {
        this.drawOrbitalDrones(ctx, state.player);
      }
    }

    // 7. Projectiles
    this.drawBullets(ctx, state.pools);

    // 8. Additive FX (Shockwaves, Lightning Arcs, Particles)
    this.drawAdditiveFX(ctx, state.pools);

    // 9. Floating Damage Numbers
    this.drawFloatingTexts(ctx, state.pools);

    ctx.restore();

    // 10. Screen-space Overdrive tint & Damage vignette
    if (state.player.overdriveActive) {
      const pulse = 0.08 + Math.sin(state.time * 14) * 0.03;
      const ovGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      ovGrad.addColorStop(0, 'rgba(255, 190, 11, 0)');
      ovGrad.addColorStop(1, `rgba(255, 190, 11, ${pulse.toFixed(3)})`);
      ctx.fillStyle = ovGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (state.damageFlash > 0.01) {
      const dGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.16, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
      dGrad.addColorStop(0, 'rgba(255, 42, 109, 0)');
      dGrad.addColorStop(1, `rgba(255, 42, 109, ${(state.damageFlash * 0.52).toFixed(3)})`);
      ctx.fillStyle = dGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 11. Adaptive controls overlay (Floating dual virtual joysticks OR PC crosshair)
    if (state.screen === GameScreen.PLAYING) {
      if (state.moveStick.active) this.drawStick(ctx, state.moveStick, COLORS.cyan);
      if (state.aimStick.active) this.drawStick(ctx, state.aimStick, state.player.weaponColor);
      if (!state.isTouchDevice && !state.aimStick.active) {
        this.drawCrosshair(ctx, state.mouseX, state.mouseY, state.player);
      }
    }
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState): void {
    const grad = ctx.createRadialGradient(
      w * 0.5, h * 0.5, 40,
      w * 0.5, h * 0.5, Math.max(w, h) * 0.74
    );
    grad.addColorStop(0, state.player.overdriveActive ? '#151026' : '#0a1226');
    grad.addColorStop(0.6, '#060915');
    grad.addColorStop(1, '#03040a');
    ctx.fillStyle = grad;
    ctx.fillRect(-30, -30, w + 60, h + 60);
  }

  private warpPoint(
    x: number,
    y: number,
    shockwaves: PooledShockwave[]
  ): { x: number; y: number } {
    let wx = x;
    let wy = y;
    for (let i = 0; i < shockwaves.length; i++) {
      const s = shockwaves[i];
      if (!s.active || s.rippleStrength <= 0) continue;
      const dx = x - s.x;
      const dy = y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 1) continue;
      const band = Math.abs(d - s.radius);
      const width = 46;
      if (band < width) {
        const lifeFrac = s.life / s.maxLife;
        const push = (1 - band / width) * s.rippleStrength * lifeFrac;
        wx += (dx / d) * push;
        wy += (dy / d) * push;
      }
    }
    return { x: wx, y: wy };
  }

  private drawReactiveGrid(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState): void {
    const spacing = w < 640 ? 48 : 60;
    const cols = Math.ceil(w / spacing) + 2;
    const rows = Math.ceil(h / spacing) + 2;
    const shockwaves = state.pools.shockwaves.items;

    // Subtle parallax shift from player position
    const ox = ((state.player.x - w * 0.5) * -0.04) % spacing;
    const oy = ((state.player.y - h * 0.5) * -0.04) % spacing;

    const baseAlpha = state.player.overdriveActive ? 0.14 : 0.085 + Math.sin(state.time * 1.3) * 0.014;
    ctx.strokeStyle = state.player.overdriveActive
      ? `rgba(255, 190, 11, ${baseAlpha.toFixed(3)})`
      : `rgba(0, 245, 212, ${baseAlpha.toFixed(3)})`;
    ctx.lineWidth = 1;

    ctx.beginPath();
    // Horizontal rippled lines
    for (let r = 0; r < rows; r++) {
      const baseY = r * spacing + oy - spacing * 0.5;
      for (let c = 0; c < cols; c++) {
        const baseX = c * spacing + ox - spacing * 0.5;
        const pt = this.warpPoint(baseX, baseY, shockwaves);
        if (c === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
    }
    // Vertical rippled lines
    for (let c = 0; c < cols; c++) {
      const baseX = c * spacing + ox - spacing * 0.5;
      for (let r = 0; r < rows; r++) {
        const baseY = r * spacing + oy - spacing * 0.5;
        const pt = this.warpPoint(baseX, baseY, shockwaves);
        if (r === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.stroke();

    // Crisp accent intersections on every 2nd grid point
    ctx.fillStyle = state.player.overdriveActive ? 'rgba(255, 190, 11, 0.25)' : 'rgba(0, 245, 212, 0.2)';
    for (let r = 0; r < rows; r += 2) {
      const baseY = r * spacing + oy - spacing * 0.5;
      for (let c = 0; c < cols; c += 2) {
        const baseX = c * spacing + ox - spacing * 0.5;
        const pt = this.warpPoint(baseX, baseY, shockwaves);
        ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
      }
    }
  }

  private drawDust(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      d.x = (d.x + d.vx * dt + 1) % 1;
      d.y = (d.y + d.vy * dt + 1) % 1;
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x * w, d.y * h, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawArenaBorder(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState): void {
    const pad = GAME_CONFIG.arenaPad;
    const col = state.player.overdriveActive ? COLORS.amber : COLORS.cyan;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#e6fffb';
    ctx.lineWidth = 2.6;
    const c = 24;
    ctx.beginPath();
    ctx.moveTo(pad, pad + c); ctx.lineTo(pad, pad); ctx.lineTo(pad + c, pad);
    ctx.moveTo(w - pad - c, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + c);
    ctx.moveTo(pad, h - pad - c); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + c, h - pad);
    ctx.moveTo(w - pad - c, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - c);
    ctx.stroke();
    ctx.restore();
  }

  private drawSniperLasers(ctx: CanvasRenderingContext2D, enemies: RenderEnemy[], w: number, h: number): void {
    const len = Math.max(w, h) * 1.4;
    ctx.save();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'sniper' || e.sniperCharge <= 0) continue;
      const ex = e.x + Math.cos(e.sniperAngle) * len;
      const ey = e.y + Math.sin(e.sniperAngle) * len;

      // Soft outer red warning beam
      ctx.globalAlpha = 0.16 + e.sniperCharge * 0.4;
      ctx.strokeStyle = COLORS.crimson;
      ctx.lineWidth = 6 * (1 - e.sniperCharge * 0.55);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Razor inner sightline
      ctx.globalAlpha = 0.4 + e.sniperCharge * 0.6;
      ctx.strokeStyle = e.sniperCharge > 0.8 ? '#ffffff' : '#ff2a6d';
      ctx.lineWidth = 1.4 + e.sniperCharge * 1.1;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawPickups(ctx: CanvasRenderingContext2D, pools: GamePools, time: number): void {
    const items = pools.pickups.items;
    ctx.save();
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      if (p.life < 2.5 && Math.floor(time * 12) % 2 === 0) continue;

      const bob = Math.sin(p.phase) * 2.5;
      ctx.save();
      ctx.translate(p.x, p.y + bob);

      if (p.kind === 'xp') {
        ctx.rotate(time * 1.8 + p.phase);
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.rotate(time * 2.4 + p.phase);
        ctx.shadowColor = COLORS.amber;
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#291c03';
        ctx.strokeStyle = COLORS.amber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const r = k % 2 === 0 ? 8.5 : 5.5;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff8dc';
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.shadowColor = COLORS.emerald;
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#052218';
        ctx.strokeStyle = COLORS.emerald;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = COLORS.emerald;
        ctx.fillRect(-4.5, -1.6, 9, 3.2);
        ctx.fillRect(-1.6, -4.5, 3.2, 9);
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D, telegraphs: RenderTelegraph[]): void {
    ctx.save();
    for (let i = 0; i < telegraphs.length; i++) {
      const tg = telegraphs[i];
      const col =
        tg.type === 'boss' ? COLORS.crimson :
        tg.type === 'shield' ? COLORS.sky :
        tg.type === 'sniper' ? COLORS.amber :
        tg.type === 'splitter' ? COLORS.lime : COLORS.magenta;
      const baseR = tg.type === 'boss' ? 58 : tg.type === 'shield' ? 24 : 18;
      const r = baseR * (1.6 - tg.progress * 0.6);

      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.rotate(tg.progress * Math.PI * 1.4);
      ctx.globalAlpha = 0.25 + tg.progress * 0.7;
      ctx.strokeStyle = col;
      ctx.lineWidth = tg.type === 'boss' ? 3 : 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, list: RenderAfterimage[]): void {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.globalAlpha = (a.life / a.maxLife) * 0.38;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(-12, -12);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, 12);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawOverdriveBeam(ctx: CanvasRenderingContext2D, p: RenderPlayer, time: number): void {
    const len = GAME_CONFIG.overdrive.beamLength;
    const width = GAME_CONFIG.overdrive.beamWidth + Math.sin(time * 38) * 5;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.globalCompositeOperation = 'lighter';

    // Outer amber glow sheath
    ctx.strokeStyle = 'rgba(255, 190, 11, 0.35)';
    ctx.lineWidth = width * 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Mid blazing cyan-gold plasma beam
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.78)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Incandescent white core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = width * 0.42;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, enemies: RenderEnemy[], time: number): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const flash = e.hitFlash > 0;
      const chilled = e.slowTimer > 0 && !flash;
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.type === 'stalker') {
        ctx.rotate(e.angle);
        const col = flash ? '#ffffff' : chilled ? '#67e8f9' : COLORS.magenta;
        ctx.shadowColor = col;
        ctx.shadowBlur = flash ? 18 : 10;
        ctx.fillStyle = flash ? '#ffffff' : '#240715';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-12, -10);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'sniper') {
        ctx.rotate(e.angle);
        const col = flash ? '#ffffff' : chilled ? '#67e8f9' : COLORS.amber;
        ctx.shadowColor = col;
        ctx.shadowBlur = flash ? 18 : 12;
        ctx.fillStyle = flash ? '#ffffff' : '#261802';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(2, -12);
        ctx.lineTo(-14, -7);
        ctx.lineTo(-14, 7);
        ctx.lineTo(2, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!flash) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = e.sniperCharge > 0 ? COLORS.crimson : COLORS.amber;
          ctx.beginPath();
          ctx.arc(6, 0, 3.2 + e.sniperCharge * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.type === 'splitter') {
        ctx.rotate(e.rot);
        const col = flash ? '#ffffff' : chilled ? '#67e8f9' : COLORS.lime;
        ctx.shadowColor = col;
        ctx.shadowBlur = flash ? 18 : 12;
        ctx.fillStyle = flash ? '#ffffff' : '#102104';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (Math.PI * 2 * k) / 3;
          const r = e.radius + 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!flash) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = COLORS.lime;
          for (let k = 0; k < 3; k++) {
            const a = (Math.PI * 2 * k) / 3 + Math.PI / 3;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 6, Math.sin(a) * 6, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (e.type === 'mini') {
        ctx.rotate(e.angle);
        const col = flash ? '#ffffff' : chilled ? '#67e8f9' : COLORS.lime;
        ctx.fillStyle = flash ? '#ffffff' : '#122604';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-7, -6.5);
        ctx.lineTo(-7, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'shield') {
        ctx.rotate(e.angle);
        const col = flash ? '#ffffff' : chilled ? '#67e8f9' : COLORS.violet;
        ctx.shadowColor = col;
        ctx.shadowBlur = flash ? 20 : 12;
        ctx.fillStyle = flash ? '#ffffff' : '#1d0d2e';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          if (k === 0) ctx.moveTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
          else ctx.lineTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Thick front energy shield arc (visual affordance: flank or pierce!)
        ctx.shadowColor = COLORS.sky;
        ctx.shadowBlur = 16;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 7, -0.92, 0.92);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 7, -0.82, 0.82);
        ctx.stroke();
      } else if (e.type === 'boss') {
        const rage = e.bossPhase === 2;
        const mainCol = flash ? '#ffffff' : rage ? COLORS.orange : COLORS.crimson;
        const secCol = rage ? COLORS.amber : COLORS.magenta;
        const pulse = 1 + Math.sin(time * (rage ? 14 : 6)) * 0.05;

        // Rotating dashed warning perimeter
        ctx.save();
        ctx.rotate(-e.rot * 0.55);
        ctx.globalAlpha = rage ? 0.55 : 0.3;
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Outer dreadnought armor
        ctx.save();
        ctx.rotate(e.rot);
        ctx.shadowColor = mainCol;
        ctx.shadowBlur = flash ? 30 : 22;
        ctx.fillStyle = flash ? '#ffffff' : rage ? '#2a0d04' : '#240511';
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI / 4) * k;
          const r = k % 2 === 0 ? e.radius : e.radius * 0.8;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (!flash) {
          ctx.strokeStyle = secCol;
          ctx.lineWidth = 3;
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
            ctx.lineTo(Math.cos(a) * (e.radius + 8), Math.sin(a) * (e.radius + 8));
            ctx.stroke();
          }
        }
        ctx.restore();

        if (!flash) {
          ctx.save();
          ctx.scale(pulse, pulse);
          ctx.shadowColor = secCol;
          ctx.shadowBlur = 22;
          ctx.fillStyle = secCol;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: RenderPlayer, time: number): void {
    const speed = Math.hypot(p.vx, p.vy);
    const blink = p.invulnTimer > 0 && p.dashTimer <= 0 && !p.overdriveActive && Math.floor(time * 18) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Shield hex aura
    if (p.shield > 0) {
      ctx.save();
      ctx.rotate(time * 0.7);
      ctx.strokeStyle = COLORS.sky;
      ctx.shadowColor = COLORS.sky;
      ctx.shadowBlur = 14;
      ctx.globalAlpha = Math.min(0.88, 0.4 + p.shield * 0.2);
      ctx.lineWidth = p.shield >= 2 ? 2.4 : 1.7;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const r = 27 + Math.sin(time * 6) * 1.1;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Overdrive aura ring
    if (p.overdriveActive) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 32 + Math.sin(time * 22) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(p.angle);
    if (blink) ctx.globalAlpha = 0.4;

    // Thruster flame
    const flameLen = 8 + Math.min(speed / 22, 16) + (p.dashTimer > 0 ? 18 : 0) + Math.random() * 5;
    const hullColor = p.overdriveActive ? COLORS.amber : p.dashTimer > 0 ? '#ffffff' : p.weaponColor;
    ctx.fillStyle = hullColor;
    ctx.shadowColor = hullColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - flameLen, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();

    // Muzzle flash
    if (p.muzzleFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(22, 0, 7 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Interceptor body
    ctx.shadowColor = hullColor;
    ctx.shadowBlur = p.overdriveActive ? 22 : 14;
    ctx.fillStyle = '#07131e';
    ctx.strokeStyle = hullColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -13);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-6, 4);
    ctx.lineTo(-12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-2, -3.8);
    ctx.lineTo(-2, 3.8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawOrbitalDrones(ctx: CanvasRenderingContext2D, p: RenderPlayer): void {
    ctx.save();
    for (let i = 0; i < p.droneCount; i++) {
      const a = p.droneAngle + (Math.PI * 2 * i) / p.droneCount;
      const dx = p.x + Math.cos(a) * 52;
      const dy = p.y + Math.sin(a) * 52;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(a + Math.PI / 2);
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#06202a';
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawBullets(ctx: CanvasRenderingContext2D, pools: GamePools): void {
    const items = pools.bullets.items;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      if (!b.active) continue;
      if (b.fromPlayer) {
        const tailLen = b.pierceLeft > 0 ? 30 : b.homing ? 18 : 16;
        const tx = b.x - Math.cos(b.angle) * tailLen;
        const ty = b.y - Math.sin(b.angle) * tailLen;
        ctx.strokeStyle = b.isCrit ? COLORS.gold : b.color;
        ctx.lineWidth = b.pierceLeft > 0 ? 5.5 : b.isCrit ? 5 : 4;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = b.pierceLeft > 0 ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo((tx + b.x) * 0.5, (ty + b.y) * 0.5);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5ea';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawAdditiveFX(ctx: CanvasRenderingContext2D, pools: GamePools): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Shockwaves
    const waves = pools.shockwaves.items;
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i];
      if (!w.active) continue;
      const ratio = w.life / w.maxLife;
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = Math.max(1, w.lineWidth * ratio);
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Chain Lightning Arcs
    const arcs = pools.arcs.items;
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i];
      if (!a.active) continue;
      const ratio = a.life / a.maxLife;
      const segs = 5;
      ctx.globalAlpha = ratio;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 3 * ratio + 1;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const jx = Math.sin(a.seed + s * 17.3) * 14;
        const jy = Math.cos(a.seed + s * 23.1) * 14;
        ctx.lineTo(a.x1 + (a.x2 - a.x1) * t + jx, a.y1 + (a.y2 - a.y1) * t + jy);
      }
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
    }

    // Particles
    const parts = pools.particles.items;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.active) continue;
      const ratio = p.life / p.maxLife;
      ctx.globalAlpha = ratio;
      if (p.spark) {
        const ang = Math.atan2(p.vy, p.vx);
        const len = Math.max(4, p.size * 2.8 * ratio);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size * ratio), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, pools: GamePools): void {
    const list = pools.texts.items;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.active) continue;
      const ratio = t.life / t.maxLife;
      ctx.globalAlpha = ratio > 0.65 ? 1 : ratio / 0.65;
      ctx.font = `${t.isCrit ? 800 : 700} ${t.size}px "SF Mono", Consolas, monospace`;
      if (t.isCrit) {
        ctx.shadowColor = COLORS.gold;
        ctx.shadowBlur = 12;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }

  private drawStick(ctx: CanvasRenderingContext2D, stick: VirtualStick, color: string): void {
    ctx.save();
    // Base ring
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = 'rgba(6, 12, 26, 0.35)';
    ctx.beginPath();
    ctx.arc(stick.originX, stick.originY, stick.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner thumb knob
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(stick.currentX, stick.currentY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, p: RenderPlayer): void {
    const gap = 8 + p.recoil * 5;
    const len = 7;
    const col = p.overdriveActive ? COLORS.amber : p.weaponColor;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-gap - len, 0); ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0); ctx.lineTo(gap + len, 0);
    ctx.moveTo(0, -gap - len); ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap); ctx.lineTo(0, gap + len);
    ctx.stroke();

    if (p.dashCooldownFrac > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, gap + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.dashCooldownFrac));
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
