import { AudioEngine } from './Audio';
import { COLORS, GAME_CONFIG, PERK_DEFS, WEAPONS } from './config';
import { InputManager } from './Input';
import { GamePools, PooledBullet } from './ObjectPool';
import { GameRenderer, RenderAfterimage, RenderEnemy, RenderTelegraph } from './Renderer';
import { SaveManager } from './SaveManager';
import {
  ActiveBossHUD,
  EnemyType,
  GameScreen,
  HUDSnapshot,
  PerkDef,
  PerkId,
  RunSummary,
  SaveData,
} from './types';
import { createInitialPerkLevels, PerkLevels, rollPerkChoices } from './Upgrades';

interface EnemyEntity {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  speed: number;
  contactDmg: number;
  score: number;
  xp: number;
  shardChance: number;
  hitFlash: number;
  slowTimer: number;
  slowMult: number;
  rot: number;
  phase: number;
  strafeDir: number;
  // Sniper state
  sniperState: 'move' | 'lock' | 'cooldown';
  sniperTimer: number;
  sniperAngle: number;
  // Boss state
  name: string;
  tier: number;
  bossPhase: 1 | 2;
  patternIdx: number;
  patternTimer: number;
  shotTimer: number;
  spiralAngle: number;
}

interface SpawnTelegraph {
  type: EnemyType;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  wave: number;
}

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const distSq = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
};

export class NeonVanguardEngine {
  public readonly save = new SaveManager();
  public readonly audio = new AudioEngine();
  private readonly input = new InputManager();
  private readonly pools = new GamePools();
  private readonly renderer = new GameRenderer();

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHUD: (snapshot: HUDSnapshot) => void;
  private onRunEnd: (summary: RunSummary) => void;
  private onSaveChanged: (data: SaveData) => void;

  private width = window.innerWidth;
  private height = window.innerHeight;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  private rafId: number | null = null;
  private lastTime = 0;
  private simTime = 0;
  private hudTimer = 0;
  private hitStopTimer = 0;

  private screen: GameScreen = GameScreen.MENU;
  private nextEnemyId = 1;

  // Player runtime state
  private player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    hp: 100,
    maxHp: 100,
    shield: 2,
    maxShield: 2,
    shieldRegenTimer: 0,
    fireCooldown: 0,
    muzzleFlash: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashCooldownMax: 1.45,
    dashDirX: 1,
    dashDirY: 0,
    afterimageTimer: 0,
    invulnTimer: 0,
    overdriveCharge: 0,
    overdriveActive: false,
    overdriveTimeLeft: 0,
    beamTickTimer: 0,
    droneAngle: 0,
    droneFireTimer: 0,
    recoil: 0,
  };

  // Run progression
  private perks: PerkLevels = createInitialPerkLevels();
  private perkChoices: Array<PerkDef & { nextLevel: number }> = [];
  private xp = 0;
  private xpToNext: number = GAME_CONFIG.xp.baseReq;
  private level = 1;
  private wave = 1;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private kills = 0;
  private leechCounter = 0;
  private bossesKilled = 0;
  private damageDealt = 0;
  private runShards = 0;
  private waveBreakTimer = 0;

  // Entities
  private enemies: EnemyEntity[] = [];
  private telegraphs: SpawnTelegraph[] = [];
  private spawnQueue: EnemyType[] = [];
  private spawnTimer = 0;
  private afterimages: RenderAfterimage[] = [];
  private activeBoss: EnemyEntity | null = null;

  // Camera feel
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  private damageFlash = 0;

  // Menu backdrop timers
  private menuDemoTimer = 0;

  private readonly handleResize = () => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.clampPlayer();
  };

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: {
      onHUD: (snapshot: HUDSnapshot) => void;
      onRunEnd: (summary: RunSummary) => void;
      onSaveChanged: (data: SaveData) => void;
    }
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onHUD = callbacks.onHUD;
    this.onRunEnd = callbacks.onRunEnd;
    this.onSaveChanged = callbacks.onSaveChanged;

    this.audio.applySettings(this.save.getData().settings);
    this.handleResize();
    this.player.x = this.width * 0.5;
    this.player.y = this.height * 0.5;

    this.input.attach(canvas, {
      onPause: () => this.togglePause(),
      onPerkSelect: (idx) => {
        if (this.screen === GameScreen.LEVEL_UP && this.perkChoices[idx]) {
          this.selectPerk(this.perkChoices[idx].id);
        }
      },
      onFirstGesture: () => this.audio.unlock(),
    });

    window.addEventListener('resize', this.handleResize);
    this.emitHUD();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.detach();
    this.audio.dispose();
  }

  public getScreen(): GameScreen {
    return this.screen;
  }

  public triggerDash(): void {
    this.input.queueDash();
  }

  public triggerOverdrive(): void {
    this.input.queueOverdrive();
  }

  public refreshSettings(): void {
    this.audio.applySettings(this.save.getData().settings);
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.save.getData().settings.haptics) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        /* ignore blocked haptics */
      }
    }
  }

  private clampPlayer(): void {
    const pad = GAME_CONFIG.arenaPad + GAME_CONFIG.player.visualRadius;
    this.player.x = clamp(this.player.x, pad, Math.max(pad, this.width - pad));
    this.player.y = clamp(this.player.y, pad, Math.max(pad, this.height - pad));
  }

  public startRun(): void {
    this.audio.unlock();
    this.audio.playUiClick();

    const saveData = this.save.getData();
    const maxHp = GAME_CONFIG.player.baseHp + saveData.stats.maxHull * 20;
    const dashCd = GAME_CONFIG.player.baseDashCooldown * (1 - saveData.stats.dashCooldown * 0.09);

    this.pools.resetAll();
    this.enemies = [];
    this.telegraphs = [];
    this.spawnQueue = [];
    this.afterimages = [];
    this.activeBoss = null;

    this.perks = createInitialPerkLevels();
    this.perkChoices = [];
    this.xp = 0;
    this.xpToNext = GAME_CONFIG.xp.baseReq;
    this.level = 1;
    this.wave = 1;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.leechCounter = 0;
    this.bossesKilled = 0;
    this.damageDealt = 0;
    this.runShards = 0;
    this.hitStopTimer = 0;
    this.damageFlash = 0;
    this.shake = 0;

    this.player = {
      x: this.width * 0.5,
      y: this.height * 0.5,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      hp: maxHp,
      maxHp,
      shield: GAME_CONFIG.player.baseShieldMax,
      maxShield: GAME_CONFIG.player.baseShieldMax,
      shieldRegenTimer: 0,
      fireCooldown: 0,
      muzzleFlash: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashCooldownMax: Math.max(0.55, dashCd),
      dashDirX: 1,
      dashDirY: 0,
      afterimageTimer: 0,
      invulnTimer: 0.7,
      overdriveCharge: 0,
      overdriveActive: false,
      overdriveTimeLeft: 0,
      beamTickTimer: 0,
      droneAngle: 0,
      droneFireTimer: 0,
      recoil: 0,
    };

    this.input.resetAll();
    this.screen = GameScreen.PLAYING;
    this.startWave(1);
    this.audio.setMusicState(true, false, false);
    this.emitHUD();
  }

  public togglePause(): void {
    if (this.screen === GameScreen.PLAYING) {
      this.screen = GameScreen.PAUSED;
      this.audio.setMusicState(false, false, false);
      this.input.resetSticks();
      this.input.mouseDown = false;
      this.emitHUD();
    } else if (this.screen === GameScreen.PAUSED) {
      this.screen = GameScreen.PLAYING;
      this.lastTime = performance.now();
      this.audio.setMusicState(true, this.activeBoss !== null, this.player.overdriveActive);
      this.emitHUD();
    }
  }

  public returnToMenu(): void {
    this.screen = GameScreen.MENU;
    this.audio.setMusicState(false, false, false);
    this.pools.resetAll();
    this.enemies = [];
    this.telegraphs = [];
    this.spawnQueue = [];
    this.afterimages = [];
    this.activeBoss = null;
    this.player.overdriveActive = false;
    this.input.resetAll();
    this.player.x = this.width * 0.5;
    this.player.y = this.height * 0.5;
    this.emitHUD();
  }

  public selectPerk(id: PerkId): void {
    if (this.screen !== GameScreen.LEVEL_UP) return;
    this.audio.playUiClick();
    this.perks[id] = (this.perks[id] ?? 0) + 1;

    if (id === 'kinetic_shield') {
      this.player.maxShield = GAME_CONFIG.player.baseShieldMax + this.perks.kinetic_shield;
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + 1);
    }

    this.spawnShockwave(this.player.x, this.player.y, 130, COLORS.cyan, 0.36, 3, 22);
    this.spawnText(this.player.x, this.player.y - 26, PERK_DEFS.find((d) => d.id === id)?.name.toUpperCase() ?? 'UPGRADED', COLORS.cyan, 15, true);

    this.perkChoices = [];
    this.screen = GameScreen.PLAYING;
    this.lastTime = performance.now();
    this.audio.setMusicState(true, this.activeBoss !== null, this.player.overdriveActive);
    this.emitHUD();
  }

  private getCurrentWeapon() {
    return WEAPONS[this.save.getData().equippedWeapon];
  }

  private startWave(num: number): void {
    this.wave = num;
    const isBoss = num % 5 === 0;
    const queue: EnemyType[] = [];

    if (isBoss) {
      queue.push('boss');
      const escorts = Math.min(6, Math.floor(num / 5) * 2);
      for (let i = 0; i < escorts; i++) queue.push('stalker');
      this.audio.playBossPhase();
    } else {
      const stalkers = 4 + Math.floor(num * 1.5);
      const snipers = num >= 2 ? Math.min(6, 1 + Math.floor((num - 1) * 0.65)) : 0;
      const splitters = num >= 2 ? Math.min(6, Math.floor(num * 0.6)) : 0;
      const shields = num >= 3 ? Math.min(5, Math.floor((num - 1) * 0.5)) : 0;

      for (let i = 0; i < stalkers; i++) queue.push('stalker');
      for (let i = 0; i < snipers; i++) queue.push('sniper');
      for (let i = 0; i < splitters; i++) queue.push('splitter');
      for (let i = 0; i < shields; i++) queue.push('shield');

      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }

    this.spawnQueue = queue;
    this.spawnTimer = 0.25;
    this.audio.setMusicState(true, isBoss, this.player.overdriveActive);
    this.spawnText(
      this.width * 0.5,
      this.height * 0.34,
      isBoss ? `SECTOR BOSS · WAVE ${num}` : `WAVE ${num}`,
      isBoss ? COLORS.crimson : COLORS.cyan,
      isBoss ? 22 : 20,
      true
    );
  }

  private getEdgeSpawn(): { x: number; y: number } {
    const pad = GAME_CONFIG.arenaPad + 24;
    let x = pad;
    let y = pad;
    for (let t = 0; t < 10; t++) {
      const side = Math.floor(Math.random() * 4);
      if (side === 0) { x = rand(pad, this.width - pad); y = pad; }
      else if (side === 1) { x = this.width - pad; y = rand(pad, this.height - pad); }
      else if (side === 2) { x = rand(pad, this.width - pad); y = this.height - pad; }
      else { x = pad; y = rand(pad, this.height - pad); }
      if (distSq(x, y, this.player.x, this.player.y) > 200 * 200) break;
    }
    return { x, y };
  }

  private spawnEnemy(type: EnemyType, x: number, y: number, waveNum: number): EnemyEntity {
    const hpScale = 1 + (waveNum - 1) * 0.12;
    const speedScale = 1 + Math.min(0.45, (waveNum - 1) * 0.03);
    const id = this.nextEnemyId++;

    const base = {
      id,
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowMult: 1,
      rot: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      sniperState: 'move' as const,
      sniperTimer: rand(1.1, 2.0),
      sniperAngle: 0,
      name: '',
      tier: 1,
      bossPhase: 1 as const,
      patternIdx: 0,
      patternTimer: 4.0,
      shotTimer: 0.7,
      spiralAngle: 0,
    };

    if (type === 'boss') {
      const tier = Math.max(1, Math.floor(waveNum / 5));
      const maxHp = Math.round(GAME_CONFIG.enemies.boss.baseHp * (1 + (tier - 1) * 0.65));
      const boss: EnemyEntity = {
        ...base,
        name: `SECTOR DREADNOUGHT MK-${tier}`,
        tier,
        radius: GAME_CONFIG.enemies.boss.radius,
        hp: maxHp,
        maxHp,
        speed: GAME_CONFIG.enemies.boss.speed + (tier - 1) * 8,
        contactDmg: GAME_CONFIG.enemies.boss.contactDmg,
        score: GAME_CONFIG.enemies.boss.score * tier,
        xp: GAME_CONFIG.enemies.boss.xp,
        shardChance: 1,
      };
      this.activeBoss = boss;
      return boss;
    }

    const cfg = GAME_CONFIG.enemies[type];
    const hp = Math.round(cfg.hp * hpScale);
    return {
      ...base,
      radius: cfg.radius,
      hp,
      maxHp: hp,
      speed: cfg.speed * speedScale,
      contactDmg: cfg.contactDmg,
      score: cfg.score,
      xp: cfg.xp,
      shardChance: cfg.shardChance,
    };
  }

  private spawnParticles(x: number, y: number, color: string, count: number, minSpd: number, maxSpd: number, spark = false): void {
    for (let i = 0; i < count; i++) {
      const p = this.pools.particles.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(minSpd, maxSpd);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.maxLife = rand(0.22, 0.56);
      p.life = p.maxLife;
      p.size = rand(1.8, 4.4);
      p.color = color;
      p.drag = rand(2.5, 5.0);
      p.spark = spark || Math.random() < 0.35;
    }
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string, duration = 0.34, lineWidth = 3, rippleStrength = 18): void {
    const s = this.pools.shockwaves.acquire();
    s.x = x;
    s.y = y;
    s.radius = 8;
    s.maxRadius = maxRadius;
    s.maxLife = duration;
    s.life = duration;
    s.color = color;
    s.lineWidth = lineWidth;
    s.rippleStrength = rippleStrength;
  }

  private spawnText(x: number, y: number, text: string, color: string, size = 13, isCrit = false): void {
    const t = this.pools.texts.acquire();
    t.x = x + rand(-8, 8);
    t.y = y;
    t.vy = isCrit ? -68 : -48;
    t.text = text;
    t.color = color;
    t.size = size;
    t.maxLife = isCrit ? 0.85 : 0.62;
    t.life = t.maxLife;
    t.isCrit = isCrit;
  }

  private spawnArc(x1: number, y1: number, x2: number, y2: number, color: string): void {
    const a = this.pools.arcs.acquire();
    a.x1 = x1;
    a.y1 = y1;
    a.x2 = x2;
    a.y2 = y2;
    a.color = color;
    a.maxLife = 0.16;
    a.life = 0.16;
    a.seed = Math.random() * 100;
  }

  private spawnPickup(kind: 'xp' | 'shard' | 'health', x: number, y: number, value: number): void {
    const p = this.pools.pickups.acquire();
    const ang = Math.random() * Math.PI * 2;
    const spd = rand(40, 110);
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(ang) * spd;
    p.vy = Math.sin(ang) * spd;
    p.value = value;
    p.life = kind === 'shard' ? 18 : 14;
    p.phase = Math.random() * Math.PI * 2;
  }

  private loop = (now: number): void => {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = clamp(rawDt, 0, 0.05);

    this.update(dt);
    this.renderFrame(dt);

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.simTime += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);

    // Camera shake decay
    if (this.shake > 0.08) {
      const a = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(a) * this.shake;
      this.shakeY = Math.sin(a) * this.shake;
      this.shake *= Math.exp(-14 * dt);
    } else {
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.screen === GameScreen.MENU) {
      this.player.angle = this.simTime * 0.4;
      this.menuDemoTimer -= dt;
      if (this.menuDemoTimer <= 0) {
        this.menuDemoTimer = 1.65;
        const rx = rand(this.width * 0.15, this.width * 0.85);
        const ry = rand(this.height * 0.15, this.height * 0.85);
        this.spawnShockwave(rx, ry, rand(90, 160), Math.random() < 0.6 ? COLORS.cyan : COLORS.magenta, 0.65, 2.2, 20);
        this.spawnParticles(rx, ry, Math.random() < 0.6 ? COLORS.cyan : COLORS.amber, 10, 40, 160, true);
      }
      this.updatePoolsOnly(dt);
      return;
    }

    if (this.screen !== GameScreen.PLAYING) {
      return;
    }

    // Brief 25ms+ hit-stop freeze frames on heavy/boss kills
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    const saveData = this.save.getData();
    const enemyTimeScale = this.player.overdriveActive ? GAME_CONFIG.overdrive.enemyTimeScale : 1.0;
    const eDt = dt * enemyTimeScale;

    this.updatePlayer(dt, saveData);
    this.updateDrones(dt);
    this.updateWaves(eDt);
    this.updateEnemies(eDt);
    this.updateBullets(dt, eDt);
    this.updatePickups(dt, saveData);
    this.updatePoolsOnly(dt);

    // Decay combo
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    // Throttled HUD sync (~20Hz) to keep React ultra light on mobile
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.05;
      this.emitHUD();
    }
  }

  private updatePlayer(dt: number, saveData: SaveData): void {
    const p = this.player;
    const weapon = WEAPONS[saveData.equippedWeapon];

    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.recoil = Math.max(0, p.recoil - dt * 18);

    // Passive shield recharge (faster with Kinetic Shield perk)
    if (p.shield < p.maxShield) {
      const regenTime = Math.max(6, GAME_CONFIG.player.shieldRegenTime - this.perks.kinetic_shield * 3);
      p.shieldRegenTimer += dt;
      if (p.shieldRegenTimer >= regenTime) {
        p.shieldRegenTimer = 0;
        p.shield += 1;
        this.spawnShockwave(p.x, p.y, 48, COLORS.sky, 0.28, 2.5, 8);
        this.spawnText(p.x, p.y - 24, 'SHIELD +1', COLORS.sky, 12);
      }
    } else {
      p.shieldRegenTimer = 0;
    }

    // Overdrive activation
    if (this.input.consumeOverdrive() && p.overdriveCharge >= 100 && !p.overdriveActive) {
      p.overdriveActive = true;
      p.overdriveCharge = 0;
      p.overdriveTimeLeft = GAME_CONFIG.overdrive.duration;
      p.invulnTimer = Math.max(p.invulnTimer, GAME_CONFIG.overdrive.duration);
      this.audio.playOverdrive();
      this.audio.setMusicState(true, this.activeBoss !== null, true);
      this.vibrate([40, 30, 80]);
      this.shake = Math.min(24, this.shake + 14);
      this.spawnShockwave(p.x, p.y, 260, COLORS.amber, 0.58, 5, 34);
      this.spawnText(p.x, p.y - 34, 'OVERDRIVE', COLORS.amber, 20, true);
    }

    if (p.overdriveActive) {
      p.overdriveTimeLeft -= dt;
      p.beamTickTimer -= dt;
      if (p.beamTickTimer <= 0) {
        p.beamTickTimer = 0.08;
        this.applyOverdriveBeamDamage();
      }
      if (p.overdriveTimeLeft <= 0) {
        p.overdriveActive = false;
        this.audio.setMusicState(true, this.activeBoss !== null, false);
      }
    }

    // Aim & Move
    const move = this.input.getMoveVector();
    const aim = this.input.getAimState(p.x, p.y, saveData.settings.autoFireDesktop);
    if (aim.angle !== null) {
      p.angle = aim.angle;
    }

    // Dash
    if (this.input.consumeDash() && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      const dx = Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05 ? move.x : Math.cos(p.angle);
      const dy = Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05 ? move.y : Math.sin(p.angle);
      const len = Math.hypot(dx, dy) || 1;
      p.dashDirX = dx / len;
      p.dashDirY = dy / len;
      p.dashTimer = GAME_CONFIG.player.dashDuration;
      p.dashCooldown = p.dashCooldownMax;
      p.invulnTimer = Math.max(p.invulnTimer, GAME_CONFIG.player.dashIFrames);
      this.audio.playDash();
      this.vibrate(20);
      this.shake = Math.min(20, this.shake + 4);
      this.spawnShockwave(p.x, p.y, 64, COLORS.cyan, 0.25, 2.5, 16);
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * GAME_CONFIG.player.dashSpeed;
      p.vy = p.dashDirY * GAME_CONFIG.player.dashSpeed;
      p.afterimageTimer -= dt;
      if (p.afterimageTimer <= 0) {
        p.afterimageTimer = 0.028;
        this.afterimages.push({
          x: p.x,
          y: p.y,
          angle: p.angle,
          life: 0.22,
          maxLife: 0.22,
          color: p.overdriveActive ? COLORS.amber : weapon.color,
        });
      }
    } else {
      p.vx += move.x * GAME_CONFIG.player.accel * dt;
      p.vy += move.y * GAME_CONFIG.player.accel * dt;
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > GAME_CONFIG.player.baseSpeed) {
        const s = GAME_CONFIG.player.baseSpeed / spd;
        p.vx = lerp(p.vx, p.vx * s, clamp(dt * 12, 0, 1));
        p.vy = lerp(p.vy, p.vy * s, clamp(dt * 12, 0, 1));
      }
      const drag = Math.exp(-(move.x === 0 && move.y === 0 ? GAME_CONFIG.player.friction : 3.2) * dt);
      p.vx *= drag;
      p.vy *= drag;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.clampPlayer();

    // Update afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    // Firing (auto-fire on right touch stick, hold click on PC, or desktop auto-fire)
    if (aim.firing && p.fireCooldown <= 0 && !p.overdriveActive) {
      const fireRateMult = 1 / (1 + this.perks.overclock * 0.2);
      p.fireCooldown = weapon.fireRate * fireRateMult;
      p.muzzleFlash = 0.05;
      p.recoil = weapon.recoil;

      const dmgMult = 1 + saveData.stats.weaponPower * 0.12;
      const critChance =
        GAME_CONFIG.player.baseCritChance +
        saveData.stats.critChance * 0.05 +
        (this.perks.explosive_crits > 0 ? 0.06 : 0);
      const speedMult = 1 + this.perks.overclock * 0.1;

      const mx = p.x + Math.cos(p.angle) * 20;
      const my = p.y + Math.sin(p.angle) * 20;

      for (let i = 0; i < weapon.pellets; i++) {
        const t = weapon.pellets === 1 ? 0 : i / (weapon.pellets - 1) - 0.5;
        const jitter = weapon.pellets === 1 ? rand(-weapon.spread, weapon.spread) : t * weapon.spread;
        const ang = p.angle + jitter;
        const isCrit = Math.random() < critChance;
        const dmg = Math.round(weapon.damage * dmgMult * (isCrit ? GAME_CONFIG.player.critMultiplier : 1));

        const b = this.pools.bullets.acquire();
        b.fromPlayer = true;
        b.x = mx;
        b.y = my;
        b.px = mx;
        b.py = my;
        b.angle = ang;
        b.vx = Math.cos(ang) * weapon.projectileSpeed * speedMult;
        b.vy = Math.sin(ang) * weapon.projectileSpeed * speedMult;
        b.radius = weapon.id === 'railgun' ? 6 : weapon.homing ? 5.5 : 4.5;
        b.damage = dmg;
        b.color = weapon.color;
        b.life = weapon.homing ? 2.2 : 1.4;
        b.pierceLeft = weapon.pierce;
        b.ricochetLeft = this.perks.ricochet;
        b.homing = weapon.homing;
        b.isCrit = isCrit;
        b.cryoLevel = this.perks.cryo_slow;
        b.hitIds.length = 0;
      }

      this.audio.playShoot(weapon.id);
      this.shake = Math.min(18, this.shake + weapon.recoil * 0.65);
      this.spawnParticles(mx, my, weapon.color, 3, 60, 160, true);
    }
  }

  private applyOverdriveBeamDamage(): void {
    const p = this.player;
    const len = GAME_CONFIG.overdrive.beamLength;
    const halfW = GAME_CONFIG.overdrive.beamWidth + 10;
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    const dmg = Math.round(GAME_CONFIG.overdrive.beamDps * 0.08 * (1 + this.save.getData().stats.weaponPower * 0.12));

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const rx = e.x - p.x;
      const ry = e.y - p.y;
      const proj = rx * dirX + ry * dirY;
      if (proj < 0 || proj > len) continue;
      const perp = Math.abs(rx * -dirY + ry * dirX);
      if (perp <= halfW + e.radius) {
        this.damageEnemy(e, i, dmg, true, true, p.angle, false);
        this.spawnParticles(e.x, e.y, COLORS.amber, 2, 60, 180, true);
      }
    }
  }

  private updateDrones(dt: number): void {
    const count = this.perks.orbital_drones;
    if (count <= 0) return;

    this.player.droneAngle += dt * 2.5;
    this.player.droneFireTimer -= dt;

    // Drones destroy enemy bullets they touch
    const bullets = this.pools.bullets.items;
    for (let i = 0; i < count; i++) {
      const a = this.player.droneAngle + (Math.PI * 2 * i) / count;
      const dx = this.player.x + Math.cos(a) * 52;
      const dy = this.player.y + Math.sin(a) * 52;

      for (let bi = 0; bi < bullets.length; bi++) {
        const b = bullets[bi];
        if (!b.active || b.fromPlayer) continue;
        if (distSq(dx, dy, b.x, b.y) < 18 * 18) {
          b.active = false;
          this.spawnParticles(b.x, b.y, COLORS.cyan, 4, 40, 120, true);
        }
      }
    }

    if (this.player.droneFireTimer <= 0 && this.enemies.length > 0) {
      this.player.droneFireTimer = Math.max(0.32, 0.72 - count * 0.08);
      for (let i = 0; i < count; i++) {
        const a = this.player.droneAngle + (Math.PI * 2 * i) / count;
        const dx = this.player.x + Math.cos(a) * 52;
        const dy = this.player.y + Math.sin(a) * 52;
        const target = this.findNearestEnemy(dx, dy, 340);
        if (target) {
          const idx = this.enemies.indexOf(target);
          if (idx >= 0) {
            this.spawnArc(dx, dy, target.x, target.y, COLORS.cyan);
            this.damageEnemy(target, idx, 22, false, true, a, false);
          }
        }
      }
    }
  }

  private findNearestEnemy(x: number, y: number, maxRange: number, excludeIds?: number[]): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD2 = maxRange * maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (excludeIds && excludeIds.includes(e.id)) continue;
      const d2 = distSq(x, y, e.x, e.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  private updateWaves(eDt: number): void {
    if (this.spawnQueue.length === 0 && this.telegraphs.length === 0 && this.enemies.length === 0) {
      this.waveBreakTimer -= eDt;
      if (this.waveBreakTimer <= 0) {
        this.waveBreakTimer = 1.5;
        this.startWave(this.wave + 1);
      }
      return;
    }

    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= eDt;
      const maxField = Math.min(26, 8 + Math.floor(this.wave * 1.4));
      if (this.spawnTimer <= 0 && this.enemies.length + this.telegraphs.length < maxField) {
        const type = this.spawnQueue.shift()!;
        const pos =
          type === 'boss'
            ? { x: this.width * 0.5, y: GAME_CONFIG.arenaPad + 100 }
            : this.getEdgeSpawn();
        this.telegraphs.push({
          type,
          x: pos.x,
          y: pos.y,
          timer: type === 'boss' ? 1.15 : 0.65,
          maxTimer: type === 'boss' ? 1.15 : 0.65,
          wave: this.wave,
        });
        this.spawnTimer = type === 'boss' ? 1.6 : clamp(0.85 - this.wave * 0.03, 0.28, 0.85);
      }
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.timer -= eDt;
      if (tg.timer <= 0) {
        const e = this.spawnEnemy(tg.type, tg.x, tg.y, tg.wave);
        this.enemies.push(e);
        const col = tg.type === 'boss' ? COLORS.crimson : tg.type === 'shield' ? COLORS.sky : COLORS.magenta;
        this.spawnShockwave(e.x, e.y, tg.type === 'boss' ? 180 : 52, col, tg.type === 'boss' ? 0.55 : 0.26, tg.type === 'boss' ? 4 : 2, tg.type === 'boss' ? 28 : 10);
        if (tg.type === 'boss') this.shake = Math.min(22, this.shake + 12);
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private updateEnemies(eDt: number): void {
    const pad = GAME_CONFIG.arenaPad;
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - eDt * 1.4);
      if (e.slowTimer > 0) {
        e.slowTimer -= eDt;
        if (e.slowTimer <= 0) e.slowMult = 1;
      }

      const dt = eDt * e.slowMult;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      const toPlayer = Math.atan2(dy, dx);

      if (e.type === 'stalker' || e.type === 'mini') {
        e.phase += dt * 5.2;
        const flank = Math.sin(e.phase) * 0.42 * e.strafeDir;
        e.angle = toPlayer;
        e.vx = lerp(e.vx, (nx - ny * flank) * e.speed, clamp(dt * 6, 0, 1));
        e.vy = lerp(e.vy, (ny + nx * flank) * e.speed, clamp(dt * 6, 0, 1));
      } else if (e.type === 'splitter') {
        e.rot += dt * 2.1;
        e.angle = toPlayer;
        e.vx = lerp(e.vx, nx * e.speed, clamp(dt * 4, 0, 1));
        e.vy = lerp(e.vy, ny * e.speed, clamp(dt * 4, 0, 1));
      } else if (e.type === 'shield') {
        // Slowly turn toward player so flanking works!
        const diff = Math.atan2(Math.sin(toPlayer - e.angle), Math.cos(toPlayer - e.angle));
        e.angle += clamp(diff, -1.6 * dt, 1.6 * dt);
        e.vx = lerp(e.vx, nx * e.speed, clamp(dt * 3, 0, 1));
        e.vy = lerp(e.vy, ny * e.speed, clamp(dt * 3, 0, 1));
      } else if (e.type === 'sniper') {
        if (e.sniperState === 'move') {
          e.angle = toPlayer;
          const radial = d > 340 ? 1 : d < 240 ? -0.8 : 0;
          e.vx = lerp(e.vx, (nx * radial - ny * 0.65 * e.strafeDir) * e.speed, clamp(dt * 5, 0, 1));
          e.vy = lerp(e.vy, (ny * radial + nx * 0.65 * e.strafeDir) * e.speed, clamp(dt * 5, 0, 1));
          e.sniperTimer -= dt;
          if (e.sniperTimer <= 0) {
            e.sniperState = 'lock';
            e.sniperTimer = 1.0; // Exact 1-second red laser telegraph!
            e.sniperAngle = toPlayer;
            this.audio.playSniperCharge();
          }
        } else if (e.sniperState === 'lock') {
          e.vx *= Math.exp(-8 * dt);
          e.vy *= Math.exp(-8 * dt);
          // Slight tracking early in lock, locks stiff near firing for fair dodge
          if (e.sniperTimer > 0.35) {
            const diff = Math.atan2(Math.sin(toPlayer - e.sniperAngle), Math.cos(toPlayer - e.sniperAngle));
            e.sniperAngle += clamp(diff, -1.5 * dt, 1.5 * dt);
          }
          e.angle = e.sniperAngle;
          e.sniperTimer -= dt;
          if (e.sniperTimer <= 0) {
            this.spawnEnemyBullet(e.x + Math.cos(e.sniperAngle) * 20, e.y + Math.sin(e.sniperAngle) * 20, e.sniperAngle, 620, 18, COLORS.crimson, 6.5);
            this.spawnParticles(e.x + Math.cos(e.sniperAngle) * 18, e.y + Math.sin(e.sniperAngle) * 18, COLORS.crimson, 8, 60, 190, true);
            e.sniperState = 'cooldown';
            e.sniperTimer = 1.75;
          }
        } else {
          e.sniperTimer -= dt;
          if (e.sniperTimer <= 0) {
            e.sniperState = 'move';
            e.sniperTimer = rand(1.1, 1.9);
          }
        }
      } else if (e.type === 'boss') {
        this.updateBoss(e, dt, nx, ny, d, toPlayer);
      }

      // Soft separation
      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        const sx = e.x - o.x;
        const sy = e.y - o.y;
        const minD = e.radius + o.radius + 2;
        const sd2 = sx * sx + sy * sy;
        if (sd2 > 0.01 && sd2 < minD * minD) {
          const sd = Math.sqrt(sd2);
          const push = ((minD - sd) / minD) * 130 * eDt;
          const ew = e.type === 'boss' ? 0.08 : e.type === 'shield' ? 0.35 : 0.7;
          const ow = o.type === 'boss' ? 0.08 : o.type === 'shield' ? 0.35 : 0.7;
          e.x += (sx / sd) * push * ew;
          e.y += (sy / sd) * push * ew;
          o.x -= (sx / sd) * push * ow;
          o.y -= (sy / sd) * push * ow;
        }
      }

      e.x = clamp(e.x + e.vx * dt, pad + e.radius, this.width - pad - e.radius);
      e.y = clamp(e.y + e.vy * dt, pad + e.radius, this.height - pad - e.radius);

      // Contact damage
      const hitR = e.radius + GAME_CONFIG.player.radius;
      if (distSq(e.x, e.y, p.x, p.y) <= hitR * hitR) {
        this.damagePlayer(e.contactDmg);
      }
    }
  }

  private updateBoss(b: EnemyEntity, dt: number, nx: number, ny: number, d: number, toPlayer: number): void {
    // Phase 2 Rage trigger at 50% HP
    if (b.bossPhase === 1 && b.hp <= b.maxHp * 0.5) {
      b.bossPhase = 2;
      this.audio.playBossPhase();
      this.shake = Math.min(26, this.shake + 18);
      this.spawnShockwave(b.x, b.y, 260, COLORS.orange, 0.65, 5, 34);
      this.spawnText(b.x, b.y - 68, 'PHASE 2 · RAGE MODE', COLORS.orange, 18, true);
    }

    const rage = b.bossPhase === 2 ? 1.48 : 1.0;
    b.rot += dt * (b.bossPhase === 2 ? 2.1 : 1.0);
    const radial = d > 260 ? 0.9 : d < 185 ? -0.6 : 0;
    b.vx = lerp(b.vx, (nx * radial - ny * 0.68) * b.speed * rage, clamp(dt * 3, 0, 1));
    b.vy = lerp(b.vy, (ny * radial + nx * 0.68) * b.speed * rage, clamp(dt * 3, 0, 1));

    b.patternTimer -= dt;
    if (b.patternTimer <= 0) {
      b.patternIdx = (b.patternIdx + 1) % 3;
      b.patternTimer = 4.2 / rage;
      b.shotTimer = 0.3;
      this.spawnShockwave(b.x, b.y, 90, b.bossPhase === 2 ? COLORS.orange : COLORS.crimson, 0.32, 3, 14);
    }

    b.shotTimer -= dt;
    if (b.shotTimer <= 0) {
      if (b.patternIdx === 0) {
        // Bullet-hell radial ring
        const count = b.bossPhase === 2 ? 16 : 12;
        const off = b.spiralAngle;
        for (let k = 0; k < count; k++) {
          const a = off + (Math.PI * 2 * k) / count;
          this.spawnEnemyBullet(b.x + Math.cos(a) * b.radius, b.y + Math.sin(a) * b.radius, a, 215 * (rage > 1.2 ? 1.12 : 1), 13, b.bossPhase === 2 ? COLORS.orange : COLORS.crimson, 6.5);
        }
        b.spiralAngle += 0.22;
        b.shotTimer = 0.92 / rage;
      } else if (b.patternIdx === 1) {
        // Spiral arms
        const arms = b.bossPhase === 2 ? 4 : 3;
        for (let k = 0; k < arms; k++) {
          const a = b.spiralAngle + (Math.PI * 2 * k) / arms;
          this.spawnEnemyBullet(b.x + Math.cos(a) * b.radius * 0.85, b.y + Math.sin(a) * b.radius * 0.85, a, 250, 12, COLORS.magenta, 6);
        }
        b.spiralAngle += 0.35;
        b.shotTimer = 0.2 / rage;
      } else {
        // Aimed spread fan
        const count = b.bossPhase === 2 ? 7 : 5;
        for (let k = 0; k < count; k++) {
          const t = k / (count - 1) - 0.5;
          const a = toPlayer + t * 0.95;
          this.spawnEnemyBullet(b.x + Math.cos(a) * b.radius, b.y + Math.sin(a) * b.radius, a, 315, 14, COLORS.amber, 7);
        }
        b.shotTimer = 0.85 / rage;
      }
    }
  }

  private spawnEnemyBullet(x: number, y: number, angle: number, speed: number, damage: number, color: string, radius: number): void {
    const b = this.pools.bullets.acquire();
    b.fromPlayer = false;
    b.x = x;
    b.y = y;
    b.px = x;
    b.py = y;
    b.angle = angle;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.radius = radius;
    b.damage = damage;
    b.color = color;
    b.life = 5.0;
    b.pierceLeft = 0;
    b.ricochetLeft = 0;
    b.homing = false;
    b.isCrit = false;
    b.cryoLevel = 0;
    b.hitIds.length = 0;
  }

  private updateBullets(dt: number, eDt: number): void {
    const items = this.pools.bullets.items;
    const pad = GAME_CONFIG.arenaPad;

    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      if (!b.active) continue;

      const stepDt = b.fromPlayer ? dt : eDt;
      b.life -= stepDt;
      if (b.life <= 0) {
        b.active = false;
        continue;
      }

      // Homing steering for Swarm Launcher
      if (b.fromPlayer && b.homing) {
        const target = this.findNearestEnemy(b.x, b.y, 440, b.hitIds);
        if (target) {
          const desired = Math.atan2(target.y - b.y, target.x - b.x);
          const diff = Math.atan2(Math.sin(desired - b.angle), Math.cos(desired - b.angle));
          b.angle += clamp(diff, -8.5 * stepDt, 8.5 * stepDt);
          const spd = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(b.angle) * spd;
          b.vy = Math.sin(b.angle) * spd;
        }
      }

      b.px = b.x;
      b.py = b.y;
      b.x += b.vx * stepDt;
      b.y += b.vy * stepDt;

      // Arena bounds / wall ricochet
      if (b.x < pad || b.x > this.width - pad || b.y < pad || b.y > this.height - pad) {
        if (b.fromPlayer && b.ricochetLeft > 0) {
          b.ricochetLeft -= 1;
          if (b.x < pad || b.x > this.width - pad) b.vx *= -1;
          if (b.y < pad || b.y > this.height - pad) b.vy *= -1;
          b.angle = Math.atan2(b.vy, b.vx);
          b.x = clamp(b.x, pad + 2, this.width - pad - 2);
          b.y = clamp(b.y, pad + 2, this.height - pad - 2);
        } else {
          b.active = false;
        }
        continue;
      }

      if (b.fromPlayer) {
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (b.hitIds.includes(e.id)) continue;
          const r = e.radius + b.radius + 2;
          if (distSq(b.x, b.y, e.x, e.y) <= r * r) {
            this.handlePlayerBulletHit(b, e, ei);
            if (!b.active) break;
          }
        }
      } else {
        const hitR = GAME_CONFIG.player.radius + b.radius * 0.72;
        if (distSq(b.x, b.y, this.player.x, this.player.y) <= hitR * hitR) {
          if (this.damagePlayer(b.damage)) {
            this.spawnParticles(b.x, b.y, b.color, 6, 40, 140, true);
            b.active = false;
          }
        }
      }
    }
  }

  private handlePlayerBulletHit(b: PooledBullet, e: EnemyEntity, eIdx: number): void {
    // Shield-Bearer frontal deflection check (piercing Railgun & Overdrive bypass shield!)
    if (e.type === 'shield' && b.pierceLeft <= 0) {
      const hitAngle = Math.atan2(b.y - e.y, b.x - e.x);
      const diff = Math.abs(Math.atan2(Math.sin(hitAngle - e.angle), Math.cos(hitAngle - e.angle)));
      if (diff < 0.98) {
        this.audio.playShieldDeflect();
        this.spawnParticles(b.x, b.y, COLORS.sky, 6, 60, 180, true);
        this.spawnText(b.x, b.y - 10, 'BLOCK', COLORS.sky, 11);
        b.active = false;
        return;
      }
    }

    b.hitIds.push(e.id);
    if (b.cryoLevel > 0) {
      e.slowTimer = 1.8 + b.cryoLevel * 0.45;
      e.slowMult = Math.max(0.32, 1 - (0.25 + b.cryoLevel * 0.1));
    }

    this.damageEnemy(e, eIdx, b.damage, b.isCrit, b.pierceLeft > 0, b.angle, true);

    // Explosive Crits perk AoE shockwave
    if (b.isCrit && this.perks.explosive_crits > 0) {
      const aoeR = 64 + this.perks.explosive_crits * 18;
      this.spawnShockwave(b.x, b.y, aoeR, COLORS.orange, 0.3, 3.2, 22);
      this.spawnParticles(b.x, b.y, COLORS.orange, 10, 70, 240, true);
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const other = this.enemies[j];
        if (other.id === e.id) continue;
        if (distSq(b.x, b.y, other.x, other.y) <= aoeR * aoeR) {
          this.damageEnemy(other, j, Math.round(b.damage * 0.45), false, true, b.angle, false);
        }
      }
    }

    // Chain Lightning perk
    if (this.perks.chain_lightning > 0) {
      const jumps = this.perks.chain_lightning + 1;
      const exclude = [e.id];
      let fromX = e.x;
      let fromY = e.y;
      for (let k = 0; k < jumps; k++) {
        const nxt = this.findNearestEnemy(fromX, fromY, 190, exclude);
        if (!nxt) break;
        exclude.push(nxt.id);
        this.spawnArc(fromX, fromY, nxt.x, nxt.y, COLORS.sky);
        fromX = nxt.x;
        fromY = nxt.y;
        const idx = this.enemies.indexOf(nxt);
        if (idx >= 0) {
          const arcDmg = Math.round(b.damage * (0.3 + this.perks.chain_lightning * 0.12));
          this.damageEnemy(nxt, idx, arcDmg, false, true, b.angle, false);
        }
      }
    }

    if (b.pierceLeft > 0) {
      b.pierceLeft -= 1;
    } else if (b.ricochetLeft > 0) {
      const next = this.findNearestEnemy(b.x, b.y, 260, b.hitIds);
      if (next) {
        b.ricochetLeft -= 1;
        const spd = Math.hypot(b.vx, b.vy);
        b.angle = Math.atan2(next.y - b.y, next.x - b.x);
        b.vx = Math.cos(b.angle) * spd;
        b.vy = Math.sin(b.angle) * spd;
      } else {
        b.active = false;
      }
    } else {
      b.active = false;
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    index: number,
    dmg: number,
    isCrit: boolean,
    _pierce: boolean,
    hitAngle: number,
    showPopup: boolean
  ): void {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitFlash = 0.085;
    this.damageDealt += dmg;

    if (e.type === 'boss' && !this.player.overdriveActive) {
      this.player.overdriveCharge = Math.min(100, this.player.overdriveCharge + GAME_CONFIG.overdrive.chargePerBossHit);
    }

    if (showPopup) {
      this.audio.playHit(isCrit);
      if (isCrit) this.vibrate(10);
      this.spawnText(
        e.x,
        e.y - e.radius - 4,
        isCrit ? `${dmg}!` : `${dmg}`,
        isCrit ? COLORS.gold : '#ffffff',
        isCrit ? 18 : 12,
        isCrit
      );
    }

    this.spawnParticles(e.x, e.y, isCrit ? COLORS.gold : COLORS.cyan, isCrit ? 6 : 3, 50, 170, true);
    if (e.type !== 'boss') {
      e.vx += Math.cos(hitAngle) * 28;
      e.vy += Math.sin(hitAngle) * 28;
    }

    if (e.hp <= 0) {
      this.handleEnemyKilled(e, index);
    }
  }

  private handleEnemyKilled(e: EnemyEntity, index: number): void {
    const liveIdx = this.enemies[index] === e ? index : this.enemies.indexOf(e);
    if (liveIdx < 0) return;
    this.enemies.splice(liveIdx, 1);

    this.kills += 1;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = GAME_CONFIG.combo.decayTime;

    const comboMult = 1 + Math.min(GAME_CONFIG.combo.maxBonus, this.combo) * 0.04;
    this.score += Math.round(e.score * comboMult);

    if (!this.player.overdriveActive) {
      this.player.overdriveCharge = Math.min(
        100,
        this.player.overdriveCharge + (e.type === 'boss' ? 40 : GAME_CONFIG.overdrive.chargePerKill)
      );
    }

    // Vampiric Leech perk healing
    if (this.perks.vampiric_leech > 0) {
      this.leechCounter += 1;
      const req = Math.max(2, 6 - this.perks.vampiric_leech);
      if (this.leechCounter >= req) {
        this.leechCounter = 0;
        const heal = this.perks.vampiric_leech * 2;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.spawnText(this.player.x, this.player.y - 24, `+${heal} HP`, COLORS.emerald, 12);
      }
    }

    // Drop XP gems & Neon Shards
    this.spawnPickup('xp', e.x, e.y, e.xp);
    if (e.type === 'boss') {
      this.activeBoss = null;
      this.bossesKilled += 1;
      this.hitStopTimer = 0.065;
      this.shake = Math.min(28, this.shake + 22);
      this.vibrate([60, 30, 90]);
      this.audio.playExplode('boss');
      this.audio.setMusicState(true, false, this.player.overdriveActive);
      // Clear enemy bullets on boss defeat
      for (const b of this.pools.bullets.items) {
        if (b.active && !b.fromPlayer) b.active = false;
      }
      this.spawnShockwave(e.x, e.y, 260, COLORS.crimson, 0.72, 6, 36);
      this.spawnShockwave(e.x, e.y, 175, COLORS.amber, 0.5, 4, 24);
      this.spawnParticles(e.x, e.y, COLORS.orange, 44, 80, 440, true);
      this.spawnText(e.x, e.y - 20, 'SECTOR CLEARED', COLORS.amber, 22, true);
      for (let k = 0; k < 6; k++) this.spawnPickup('shard', e.x + rand(-26, 26), e.y + rand(-26, 26), 10);
      this.spawnPickup('health', e.x, e.y, 35);
      return;
    }

    if (Math.random() < e.shardChance) {
      this.spawnPickup('shard', e.x, e.y, e.type === 'shield' ? 6 : 3);
    }
    if (Math.random() < 0.065) {
      this.spawnPickup('health', e.x, e.y, 20);
    }

    // Splitter breaks into 3 fast mini-drones!
    if (e.type === 'splitter') {
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 * k) / 3 + Math.random() * 0.5;
        const m = this.spawnEnemy('mini', e.x + Math.cos(a) * 16, e.y + Math.sin(a) * 16, this.wave);
        m.vx = Math.cos(a) * 190;
        m.vy = Math.sin(a) * 190;
        this.enemies.push(m);
      }
    }

    const heavy = e.type === 'shield';
    if (heavy) this.hitStopTimer = 0.025; // Crisp 25ms hit-stop!
    this.audio.playExplode(heavy ? 'heavy' : 'small');
    this.shake = Math.min(22, this.shake + (heavy ? 8 : 3.2));
    const col =
      e.type === 'shield' ? COLORS.violet :
      e.type === 'sniper' ? COLORS.amber :
      e.type === 'splitter' || e.type === 'mini' ? COLORS.lime : COLORS.magenta;
    this.spawnShockwave(e.x, e.y, heavy ? 110 : 62, col, heavy ? 0.36 : 0.25, heavy ? 3.5 : 2.2, heavy ? 22 : 12);
    this.spawnParticles(e.x, e.y, col, heavy ? 22 : 12, 60, heavy ? 290 : 220, true);
  }

  private damagePlayer(amount: number): boolean {
    const p = this.player;
    if (p.invulnTimer > 0 || this.screen !== GameScreen.PLAYING) return false;

    this.combo = Math.floor(this.combo * 0.5);

    if (p.shield > 0) {
      p.shield -= 1;
      p.invulnTimer = 0.55;
      this.audio.playShieldDeflect();
      this.vibrate(25);
      this.shake = Math.min(18, this.shake + 6);
      this.spawnShockwave(p.x, p.y, 82, COLORS.sky, 0.34, 3.5, 18);
      this.spawnText(p.x, p.y - 26, 'SHIELD ABSORB', COLORS.sky, 13);
      return true;
    }

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = GAME_CONFIG.player.damageIFrames;
    this.damageFlash = 0.92;
    this.audio.playPlayerHit();
    this.vibrate([35, 25, 45]);
    this.shake = Math.min(24, this.shake + 12);
    this.spawnShockwave(p.x, p.y, 80, COLORS.magenta, 0.32, 3, 20);
    this.spawnParticles(p.x, p.y, COLORS.magenta, 16, 70, 260, true);

    if (p.hp <= 0) {
      this.endRun();
    }
    return true;
  }

  private updatePickups(dt: number, saveData: SaveData): void {
    const magnetR = GAME_CONFIG.player.baseMagnetRange + saveData.stats.magnetRange * 32;
    const items = this.pools.pickups.items;
    const p = this.player;

    for (let i = 0; i < items.length; i++) {
      const g = items[i];
      if (!g.active) continue;
      g.life -= dt;
      g.phase += dt * 4.5;
      if (g.life <= 0) {
        g.active = false;
        continue;
      }

      g.vx *= Math.exp(-5 * dt);
      g.vy *= Math.exp(-5 * dt);

      const d2 = distSq(g.x, g.y, p.x, p.y);
      if (d2 < magnetR * magnetR && d2 > 1) {
        const d = Math.sqrt(d2);
        const pull = 360 + (1 - d / magnetR) * 420;
        g.vx = lerp(g.vx, ((p.x - g.x) / d) * pull, clamp(dt * 12, 0, 1));
        g.vy = lerp(g.vy, ((p.y - g.y) / d) * pull, clamp(dt * 12, 0, 1));
      }

      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (d2 < 24 * 24) {
        g.active = false;
        this.audio.playPickup(g.kind);
        if (g.kind === 'xp') {
          this.xp += g.value;
          if (this.xp >= this.xpToNext) {
            this.triggerLevelUp();
          }
        } else if (g.kind === 'shard') {
          this.runShards += g.value;
          this.spawnText(p.x, p.y - 22, `+${g.value} SHARD`, COLORS.amber, 12);
        } else {
          const heal = Math.min(g.value, p.maxHp - p.hp);
          p.hp = Math.min(p.maxHp, p.hp + g.value);
          this.spawnText(p.x, p.y - 22, heal > 0 ? `+${heal} HP` : 'HULL FULL', COLORS.emerald, 12);
        }
      }
    }
  }

  private triggerLevelUp(): void {
    this.xp -= this.xpToNext;
    this.level += 1;
    this.xpToNext = Math.round(GAME_CONFIG.xp.baseReq * Math.pow(GAME_CONFIG.xp.growth, this.level - 1));
    this.audio.playLevelUp();
    this.vibrate([25, 20, 35]);
    this.perkChoices = rollPerkChoices(this.perks, 3);
    this.screen = GameScreen.LEVEL_UP;
    this.audio.setMusicState(false, false, false);
    this.input.resetSticks();
    this.input.mouseDown = false;
    this.emitHUD();
  }

  private updatePoolsOnly(dt: number): void {
    const parts = this.pools.particles.items;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    const waves = this.pools.shockwaves.items;
    for (let i = 0; i < waves.length; i++) {
      const s = waves[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      const t = 1 - s.life / s.maxLife;
      s.radius = lerp(8, s.maxRadius, 1 - (1 - t) * (1 - t));
    }

    const arcs = this.pools.arcs.items;
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i];
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }

    const texts = this.pools.texts.items;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) { t.active = false; continue; }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2.8 * dt);
    }
  }

  private endRun(): void {
    this.screen = GameScreen.GAME_OVER;
    this.audio.setMusicState(false, false, false);
    this.audio.playGameOver();
    this.vibrate([80, 40, 120]);
    this.spawnShockwave(this.player.x, this.player.y, 190, COLORS.magenta, 0.65, 5, 30);
    this.spawnParticles(this.player.x, this.player.y, COLORS.cyan, 36, 70, 340, true);
    this.spawnParticles(this.player.x, this.player.y, COLORS.magenta, 28, 60, 290, true);
    this.input.resetAll();

    // Bonus wave shards for steady progression
    const bonusShards = Math.max(0, (this.wave - 1) * 4);
    const totalShards = this.runShards + bonusShards;

    const result = this.save.recordRunResult({
      score: this.score,
      wave: this.wave,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      maxCombo: this.maxCombo,
      shardsEarned: totalShards,
      levelReached: this.level,
    });

    this.onSaveChanged(result.data);
    this.onRunEnd({
      score: this.score,
      highScore: result.data.highScore,
      isNewBest: result.isNewBest,
      wave: this.wave,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      damageDealt: this.damageDealt,
      maxCombo: this.maxCombo,
      shardsEarned: totalShards,
      levelReached: this.level,
      weaponUsed: result.data.equippedWeapon,
      completedMissions: result.newlyCompleted,
    });
    this.emitHUD();
  }

  private renderFrame(dt: number): void {
    const weapon = this.getCurrentWeapon();
    const enemiesView: RenderEnemy[] = this.enemies.map((e) => ({
      id: e.id,
      type: e.type,
      x: e.x,
      y: e.y,
      radius: e.radius,
      angle: e.angle,
      hp: e.hp,
      maxHp: e.maxHp,
      hitFlash: e.hitFlash,
      slowTimer: e.slowTimer,
      rot: e.rot,
      phase: e.phase,
      sniperCharge: e.sniperState === 'lock' ? clamp(1 - e.sniperTimer / 1.0, 0, 1) : 0,
      sniperAngle: e.sniperAngle,
      bossPhase: e.bossPhase,
    }));

    const tgView: RenderTelegraph[] = this.telegraphs.map((tg) => ({
      type: tg.type,
      x: tg.x,
      y: tg.y,
      progress: clamp(1 - tg.timer / tg.maxTimer, 0, 1),
    }));

    this.renderer.render(
      this.ctx,
      {
        width: this.width,
        height: this.height,
        time: this.simTime,
        screen: this.screen,
        shakeX: this.shakeX,
        shakeY: this.shakeY,
        player: {
          x: this.player.x,
          y: this.player.y,
          vx: this.player.vx,
          vy: this.player.vy,
          angle: this.player.angle,
          shield: this.player.shield,
          maxShield: this.player.maxShield,
          invulnTimer: this.player.invulnTimer,
          dashTimer: this.player.dashTimer,
          dashCooldownFrac: clamp(this.player.dashCooldown / this.player.dashCooldownMax, 0, 1),
          muzzleFlash: this.player.muzzleFlash,
          weaponColor: weapon.color,
          overdriveActive: this.player.overdriveActive,
          overdriveTimeLeft: this.player.overdriveTimeLeft,
          droneCount: this.perks.orbital_drones,
          droneAngle: this.player.droneAngle,
          recoil: this.player.recoil,
        },
        enemies: enemiesView,
        telegraphs: tgView,
        afterimages: this.afterimages,
        pools: this.pools,
        moveStick: this.input.moveStick,
        aimStick: this.input.aimStick,
        isTouchDevice: this.input.isTouchDevice,
        mouseX: this.input.mouseX,
        mouseY: this.input.mouseY,
        damageFlash: this.damageFlash,
      },
      dt
    );
  }

  private emitHUD(): void {
    const boss: ActiveBossHUD | null = this.activeBoss
      ? {
          name: this.activeBoss.name,
          hp: Math.max(0, Math.ceil(this.activeBoss.hp)),
          maxHp: this.activeBoss.maxHp,
          phase: this.activeBoss.bossPhase,
          wave: this.wave,
        }
      : null;

    const activePerks = PERK_DEFS.filter((d) => this.perks[d.id] > 0).map((d) => ({
      id: d.id,
      name: d.name,
      level: this.perks[d.id],
      color: d.color,
    }));

    const regenTime = Math.max(6, GAME_CONFIG.player.shieldRegenTime - this.perks.kinetic_shield * 3);

    this.onHUD({
      screen: this.screen,
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      maxShield: this.player.maxShield,
      shieldRegenFrac: this.player.shield < this.player.maxShield ? clamp(this.player.shieldRegenTimer / regenTime, 0, 1) : 1,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      wave: this.wave,
      enemiesRemaining: this.enemies.length + this.spawnQueue.length + this.telegraphs.length,
      score: this.score,
      highScore: Math.max(this.score, this.save.getData().highScore),
      combo: this.combo,
      comboTimerFrac: this.combo > 0 ? clamp(this.comboTimer / GAME_CONFIG.combo.decayTime, 0, 1) : 0,
      runShards: this.runShards,
      overdriveCharge: this.player.overdriveCharge,
      overdriveActive: this.player.overdriveActive,
      overdriveTimeLeft: this.player.overdriveTimeLeft,
      dashCooldownFrac: clamp(this.player.dashCooldown / this.player.dashCooldownMax, 0, 1),
      dashCooldownSec: this.player.dashCooldown,
      boss,
      activePerks,
      perkChoices: this.perkChoices,
      isTouchDevice: this.input.isTouchDevice,
    });
  }
}
