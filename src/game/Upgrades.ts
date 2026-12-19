import { PERK_DEFS } from './config';
import { PerkDef, PerkId } from './types';

export type PerkLevels = Record<PerkId, number>;

export function createInitialPerkLevels(): PerkLevels {
  return {
    chain_lightning: 0,
    orbital_drones: 0,
    ricochet: 0,
    vampiric_leech: 0,
    cryo_slow: 0,
    explosive_crits: 0,
    overclock: 0,
    kinetic_shield: 0,
  };
}

export function rollPerkChoices(
  current: PerkLevels,
  count = 3
): Array<PerkDef & { nextLevel: number }> {
  const available = PERK_DEFS.filter((def) => current[def.id] < def.maxLevel);
  if (available.length === 0) {
    // Fallback if player maxed everything
    return PERK_DEFS.slice(0, count).map((def) => ({
      ...def,
      nextLevel: current[def.id] + 1,
    }));
  }

  // Weighted shuffle giving subtle excitement to rare/epic cards
  const weighted = available.map((def) => {
    const w = def.rarity === 'EPIC' ? 1.15 : def.rarity === 'RARE' ? 1.1 : 1.0;
    return { def, score: Math.random() * w };
  });
  weighted.sort((a, b) => b.score - a.score);

  return weighted.slice(0, Math.min(count, weighted.length)).map(({ def }) => ({
    ...def,
    nextLevel: current[def.id] + 1,
  }));
}
