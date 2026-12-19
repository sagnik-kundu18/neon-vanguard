import { MISSION_TEMPLATES, STAT_UPGRADES, WEAPONS, getUpgradeCost } from './config';
import { GameSettings, MissionId, MissionProgress, SaveData, StatUpgradeId, WeaponId } from './types';

const STORAGE_KEY = 'neon_vanguard_overdrive_save_v1';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildDailyMissions(): MissionProgress[] {
  const pool: MissionId[] = ['kill_boss', 'combo_25', 'wave_6', 'kills_100', 'cr_50', 'level_6'];
  // Deterministic daily rotation based on date string
  const day = todayKey();
  let seed = 0;
  for (let i = 0; i < day.length; i++) {
    seed = (seed * 31 + day.charCodeAt(i)) % 997;
  }
  const picks: MissionId[] = [];
  // Always ensure first two iconic missions appear cleanly on fresh start
  const ordered = [
    pool[seed % pool.length],
    pool[(seed + 2) % pool.length],
    pool[(seed + 4) % pool.length],
  ];
  for (const id of ordered) {
    if (!picks.includes(id)) picks.push(id);
  }
  for (const id of pool) {
    if (picks.length >= 3) break;
    if (!picks.includes(id)) picks.push(id);
  }
  return picks.map((id) => {
    const t = MISSION_TEMPLATES[id];
    return {
      id,
      title: t.title,
      target: t.target,
      progress: 0,
      reward: t.reward,
      claimed: false,
    };
  });
}

function defaultSettings(): GameSettings {
  return {
    musicVolume: 0.45,
    sfxVolume: 0.72,
    musicMuted: false,
    sfxMuted: false,
    haptics: true,
    autoFireDesktop: false,
  };
}

function createDefaultSave(): SaveData {
  return {
    highScore: 0,
    bestWave: 1,
    shards: 60, // Starter shards so players can immediately explore Armory upgrades
    ownedWeapons: ['pulse'],
    equippedWeapon: 'pulse',
    stats: {
      maxHull: 0,
      weaponPower: 0,
      critChance: 0,
      magnetRange: 0,
      dashCooldown: 0,
    },
    missionDay: todayKey(),
    missions: buildDailyMissions(),
    settings: defaultSettings(),
    totalRuns: 0,
    totalKills: 0,
  };
}

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const base = createDefaultSave();
      const merged: SaveData = {
        ...base,
        ...parsed,
        stats: { ...base.stats, ...(parsed.stats ?? {}) },
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        ownedWeapons:
          Array.isArray(parsed.ownedWeapons) && parsed.ownedWeapons.length > 0
            ? parsed.ownedWeapons.filter((w): w is WeaponId => w in WEAPONS)
            : ['pulse'],
        equippedWeapon:
          parsed.equippedWeapon && parsed.equippedWeapon in WEAPONS
            ? parsed.equippedWeapon
            : 'pulse',
      };

      if (!merged.ownedWeapons.includes('pulse')) {
        merged.ownedWeapons.unshift('pulse');
      }
      if (!merged.ownedWeapons.includes(merged.equippedWeapon)) {
        merged.equippedWeapon = 'pulse';
      }

      if (merged.missionDay !== todayKey() || !Array.isArray(parsed.missions) || parsed.missions.length !== 3) {
        merged.missionDay = todayKey();
        merged.missions = buildDailyMissions();
      }
      return merged;
    } catch {
      return createDefaultSave();
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* ignore quota/sandbox errors */
    }
  }

  public getData(): SaveData {
    return {
      ...this.data,
      ownedWeapons: [...this.data.ownedWeapons],
      stats: { ...this.data.stats },
      settings: { ...this.data.settings },
      missions: this.data.missions.map((m) => ({ ...m })),
    };
  }

  public updateSettings(partial: Partial<GameSettings>): SaveData {
    this.data.settings = { ...this.data.settings, ...partial };
    this.persist();
    return this.getData();
  }

  public purchaseOrEquipWeapon(id: WeaponId): { ok: boolean; data: SaveData } {
    const def = WEAPONS[id];
    if (!def) return { ok: false, data: this.getData() };

    if (this.data.ownedWeapons.includes(id)) {
      this.data.equippedWeapon = id;
      this.persist();
      return { ok: true, data: this.getData() };
    }

    if (this.data.shards < def.cost) {
      return { ok: false, data: this.getData() };
    }

    this.data.shards -= def.cost;
    this.data.ownedWeapons.push(id);
    this.data.equippedWeapon = id;
    this.persist();
    return { ok: true, data: this.getData() };
  }

  public upgradeStat(id: StatUpgradeId): { ok: boolean; data: SaveData } {
    const def = STAT_UPGRADES.find((s) => s.id === id);
    if (!def) return { ok: false, data: this.getData() };
    const current = this.data.stats[id] ?? 0;
    if (current >= def.maxLevel) return { ok: false, data: this.getData() };

    const cost = getUpgradeCost(def, current);
    if (this.data.shards < cost) return { ok: false, data: this.getData() };

    this.data.shards -= cost;
    this.data.stats[id] = current + 1;
    this.persist();
    return { ok: true, data: this.getData() };
  }

  public claimMission(id: MissionId): { ok: boolean; reward: number; data: SaveData } {
    const m = this.data.missions.find((item) => item.id === id);
    if (!m || m.claimed || m.progress < m.target) {
      return { ok: false, reward: 0, data: this.getData() };
    }
    m.claimed = true;
    this.data.shards += m.reward;
    this.persist();
    return { ok: true, reward: m.reward, data: this.getData() };
  }

  public recordRunResult(params: {
    score: number;
    wave: number;
    kills: number;
    bossesKilled: number;
    maxCombo: number;
    shardsEarned: number;
    levelReached: number;
  }): { isNewBest: boolean; newlyCompleted: string[]; data: SaveData } {
    const isNewBest = params.score > this.data.highScore;
    if (isNewBest) this.data.highScore = params.score;
    if (params.wave > this.data.bestWave) this.data.bestWave = params.wave;
    this.data.shards += params.shardsEarned;
    this.data.totalRuns += 1;
    this.data.totalKills += params.kills;

    const newlyCompleted: string[] = [];
    for (const m of this.data.missions) {
      const wasDone = m.progress >= m.target;
      switch (m.id) {
        case 'kill_boss':
          m.progress = Math.min(m.target, m.progress + params.bossesKilled);
          break;
        case 'combo_25':
          m.progress = Math.min(m.target, Math.max(m.progress, params.maxCombo));
          break;
        case 'wave_6':
          m.progress = Math.min(m.target, Math.max(m.progress, params.wave));
          break;
        case 'kills_100':
          m.progress = Math.min(m.target, m.progress + params.kills);
          break;
        case 'cr_50':
          m.progress = Math.min(m.target, m.progress + params.shardsEarned);
          break;
        case 'level_6':
          m.progress = Math.min(m.target, Math.max(m.progress, params.levelReached));
          break;
      }
      if (!wasDone && m.progress >= m.target) {
        newlyCompleted.push(m.title);
      }
    }

    this.persist();
    return { isNewBest, newlyCompleted, data: this.getData() };
  }
}
