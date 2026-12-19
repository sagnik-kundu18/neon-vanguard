export enum GameScreen {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  LEVEL_UP = 'LEVEL_UP',
  GAME_OVER = 'GAME_OVER',
}

export type WeaponId = 'pulse' | 'scatter' | 'railgun' | 'swarm';

export type StatUpgradeId = 'maxHull' | 'weaponPower' | 'critChance' | 'magnetRange' | 'dashCooldown';

export type PerkId =
  | 'chain_lightning'
  | 'orbital_drones'
  | 'ricochet'
  | 'vampiric_leech'
  | 'cryo_slow'
  | 'explosive_crits'
  | 'overclock'
  | 'kinetic_shield';

export type EnemyType = 'stalker' | 'sniper' | 'splitter' | 'mini' | 'shield' | 'boss';

export type MissionId = 'kill_boss' | 'combo_25' | 'wave_6' | 'kills_100' | 'cr_50' | 'level_6';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  tagline: string;
  cost: number;
  fireRate: number;
  damage: number;
  projectileSpeed: number;
  pellets: number;
  spread: number;
  pierce: number;
  homing: boolean;
  color: string;
  recoil: number;
}

export interface StatUpgradeDef {
  id: StatUpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  formatValue: (level: number) => string;
}

export interface PerkDef {
  id: PerkId;
  name: string;
  rarity: 'COMMON' | 'RARE' | 'EPIC';
  color: string;
  maxLevel: number;
  summary: (nextLevel: number) => string;
}

export interface MissionProgress {
  id: MissionId;
  title: string;
  target: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicMuted: boolean;
  sfxMuted: boolean;
  haptics: boolean;
  autoFireDesktop: boolean;
}

export interface SaveData {
  highScore: number;
  bestWave: number;
  shards: number;
  ownedWeapons: WeaponId[];
  equippedWeapon: WeaponId;
  stats: Record<StatUpgradeId, number>;
  missionDay: string;
  missions: MissionProgress[];
  settings: GameSettings;
  totalRuns: number;
  totalKills: number;
}

export interface ActiveBossHUD {
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  wave: number;
}

export interface HUDSnapshot {
  screen: GameScreen;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldRegenFrac: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number;
  enemiesRemaining: number;
  score: number;
  highScore: number;
  combo: number;
  comboTimerFrac: number;
  runShards: number;
  overdriveCharge: number; // 0..100
  overdriveActive: boolean;
  overdriveTimeLeft: number;
  dashCooldownFrac: number; // 0 = ready, 1 = just used
  dashCooldownSec: number;
  boss: ActiveBossHUD | null;
  activePerks: Array<{ id: PerkId; name: string; level: number; color: string }>;
  perkChoices: Array<PerkDef & { nextLevel: number }>;
  isTouchDevice: boolean;
}

export interface RunSummary {
  score: number;
  highScore: number;
  isNewBest: boolean;
  wave: number;
  kills: number;
  bossesKilled: number;
  damageDealt: number;
  maxCombo: number;
  shardsEarned: number;
  levelReached: number;
  weaponUsed: WeaponId;
  completedMissions: string[];
}
