import { GAME_CONFIG } from './config';

export interface PooledBullet {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
  pierceLeft: number;
  ricochetLeft: number;
  homing: boolean;
  isCrit: boolean;
  cryoLevel: number;
  hitIds: number[];
}

export interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  drag: number;
  spark: boolean;
}

export interface PooledText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  isCrit: boolean;
}

export interface PooledPickup {
  active: boolean;
  kind: 'xp' | 'shard' | 'health';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  phase: number;
}

export interface PooledShockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  rippleStrength: number;
}

export interface PooledArc {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  seed: number;
}

function makePool<T extends { active: boolean }>(size: number, factory: () => T) {
  const items: T[] = new Array(size);
  for (let i = 0; i < size; i++) {
    items[i] = factory();
  }
  let cursor = 0;

  return {
    items,
    acquire(): T {
      const len = items.length;
      for (let i = 0; i < len; i++) {
        const idx = (cursor + i) % len;
        if (!items[idx].active) {
          cursor = (idx + 1) % len;
          items[idx].active = true;
          return items[idx];
        }
      }
      // Overwrite oldest slot to avoid GC allocation spikes
      const fallback = items[cursor];
      cursor = (cursor + 1) % len;
      fallback.active = true;
      return fallback;
    },
    clear() {
      for (let i = 0; i < items.length; i++) {
        items[i].active = false;
      }
      cursor = 0;
    },
  };
}

export class GamePools {
  public readonly bullets = makePool<PooledBullet>(GAME_CONFIG.pools.bullets, () => ({
    active: false,
    fromPlayer: true,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 4,
    damage: 10,
    color: '#00f5d4',
    life: 0,
    pierceLeft: 0,
    ricochetLeft: 0,
    homing: false,
    isCrit: false,
    cryoLevel: 0,
    hitIds: [],
  }));

  public readonly particles = makePool<PooledParticle>(GAME_CONFIG.pools.particles, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.4,
    size: 3,
    color: '#00f5d4',
    drag: 3,
    spark: false,
  }));

  public readonly texts = makePool<PooledText>(GAME_CONFIG.pools.texts, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -48,
    text: '',
    color: '#ffffff',
    size: 13,
    life: 0,
    maxLife: 0.7,
    isCrit: false,
  }));

  public readonly pickups = makePool<PooledPickup>(GAME_CONFIG.pools.pickups, () => ({
    active: false,
    kind: 'xp',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    value: 10,
    life: 0,
    phase: 0,
  }));

  public readonly shockwaves = makePool<PooledShockwave>(GAME_CONFIG.pools.shockwaves, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 8,
    maxRadius: 90,
    life: 0,
    maxLife: 0.35,
    color: '#00f5d4',
    lineWidth: 3,
    rippleStrength: 18,
  }));

  public readonly arcs = makePool<PooledArc>(GAME_CONFIG.pools.arcs, () => ({
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    color: '#38bdf8',
    life: 0,
    maxLife: 0.14,
    seed: 0,
  }));

  public resetAll(): void {
    this.bullets.clear();
    this.particles.clear();
    this.texts.clear();
    this.pickups.clear();
    this.shockwaves.clear();
    this.arcs.clear();
  }
}
