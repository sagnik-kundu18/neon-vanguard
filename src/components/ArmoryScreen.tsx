import React, { useState } from 'react';
import { Check, Crosshair, Lock, Target, TrendingUp, X, Zap } from 'lucide-react';
import { STAT_UPGRADES, WEAPON_LIST, getUpgradeCost } from '../game/config';
import { MissionId, SaveData, StatUpgradeId, WeaponId } from '../game/types';

interface ArmoryScreenProps {
  save: SaveData;
  onClose: () => void;
  onWeaponAction: (id: WeaponId) => void;
  onUpgradeStat: (id: StatUpgradeId) => void;
  onClaimMission: (id: MissionId) => void;
}

type Tab = 'weapons' | 'upgrades' | 'missions';

export const ArmoryScreen: React.FC<ArmoryScreenProps> = ({
  save,
  onClose,
  onWeaponAction,
  onUpgradeStat,
  onClaimMission,
}) => {
  const [tab, setTab] = useState<Tab>('weapons');
  const claimable = save.missions.filter((m) => !m.claimed && m.progress >= m.target).length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060d]/85 backdrop-blur-md safe-top safe-bottom safe-x">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-[#00f5d4]/30 bg-[#070d1c]/95 shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-black tracking-wider text-white">ARMORY</h2>
            <span className="font-mono-tab text-sm font-bold text-[#ffbe0b] flex items-center gap-1">
              <Zap className="w-4 h-4 fill-[#ffbe0b]/30" />
              {save.shards.toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Armory"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700/70 text-slate-300 hover:border-[#00f5d4]/60 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Controls */}
        <div className="flex items-center gap-1 p-2 mx-5 mt-4 rounded-xl bg-slate-900/90 border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('weapons')}
            className={`flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
              tab === 'weapons'
                ? 'bg-[#00f5d4] text-[#041216]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Crosshair className="w-4 h-4" />
            <span>Weapons</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('upgrades')}
            className={`flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
              tab === 'upgrades'
                ? 'bg-[#00f5d4] text-[#041216]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Stats</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('missions')}
            className={`flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
              tab === 'missions'
                ? 'bg-[#00f5d4] text-[#041216]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Target className="w-4 h-4" />
            <span>Missions{claimable > 0 ? ` (${claimable})` : ''}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto armory-scroll p-5">
          {tab === 'weapons' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {WEAPON_LIST.map((w) => {
                const owned = save.ownedWeapons.includes(w.id);
                const equipped = save.equippedWeapon === w.id;
                const canAfford = save.shards >= w.cost;

                return (
                  <div
                    key={w.id}
                    className={`rounded-xl p-4 border flex flex-col justify-between gap-3 bg-slate-950/65 ${
                      equipped ? 'border-[#00f5d4]' : 'border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold" style={{ color: w.color }}>
                          {w.name}
                        </h3>
                        {equipped ? (
                          <span className="font-mono-tab text-[10px] font-bold text-[#00f5d4]">EQUIPPED</span>
                        ) : !owned ? (
                          <Lock className="w-4 h-4 text-slate-500" />
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{w.tagline}</p>

                      <div className="flex items-center gap-3 mt-3 font-mono-tab text-[11px] text-slate-300">
                        <span>DMG {w.damage}{w.pellets > 1 ? `×${w.pellets}` : ''}</span>
                        <span className="text-slate-600">·</span>
                        <span>{(1 / w.fireRate).toFixed(1)}/s</span>
                        {w.pierce > 0 && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-[#38bdf8]">PIERCE</span>
                          </>
                        )}
                        {w.homing && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-[#c084fc]">HOMING</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!owned && !canAfford)}
                      onClick={() => onWeaponAction(w.id)}
                      className={`min-h-[44px] w-full rounded-lg font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all ${
                        equipped
                          ? 'bg-slate-800/80 text-slate-400 cursor-default'
                          : owned
                            ? 'bg-[#00f5d4]/15 border border-[#00f5d4]/60 text-[#00f5d4] hover:bg-[#00f5d4]/25 cursor-pointer'
                            : canAfford
                              ? 'bg-[#ffbe0b] text-[#041216] hover:bg-[#ffd166] cursor-pointer'
                              : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Equipped</span>
                        </>
                      ) : owned ? (
                        <span>Equip</span>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 fill-current" />
                          <span>Unlock · {w.cost}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="flex flex-col gap-3">
              {STAT_UPGRADES.map((s) => {
                const lvl = save.stats[s.id] ?? 0;
                const maxed = lvl >= s.maxLevel;
                const cost = getUpgradeCost(s, lvl);
                const canAfford = save.shards >= cost;

                return (
                  <div
                    key={s.id}
                    className="rounded-xl p-4 border border-slate-800 bg-slate-950/65 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between sm:justify-start gap-3">
                        <h3 className="text-sm sm:text-base font-extrabold text-white">{s.name}</h3>
                        <span className="font-mono-tab text-xs font-bold text-[#00f5d4]">
                          {s.formatValue(lvl)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{s.description}</p>

                      <div className="flex items-center gap-1 mt-2.5">
                        {Array.from({ length: s.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 max-w-[28px] rounded-xs ${
                              i < lvl ? 'bg-[#00f5d4]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={maxed || !canAfford}
                      onClick={() => onUpgradeStat(s.id)}
                      className={`min-h-[44px] sm:min-w-[144px] px-4 rounded-lg font-mono-tab font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                        maxed
                          ? 'bg-slate-800/80 text-slate-400 cursor-default'
                          : canAfford
                            ? 'bg-[#ffbe0b] text-[#041216] hover:bg-[#ffd166] cursor-pointer'
                            : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {maxed ? (
                        <span>Maxed</span>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 fill-current" />
                          <span>{cost} Shards</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'missions' && (
            <div className="flex flex-col gap-3">
              {save.missions.map((m) => {
                const done = m.progress >= m.target;
                const frac = Math.max(0, Math.min(1, m.progress / m.target));

                return (
                  <div
                    key={m.id}
                    className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/65 ${
                      done && !m.claimed ? 'border-[#ffbe0b]/70' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-white">{m.title}</h3>
                        <span className="font-mono-tab text-xs text-slate-400">
                          {m.progress}/{m.target}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden mt-2">
                        <div
                          className="h-full origin-left transition-transform duration-150"
                          style={{
                            transform: `scaleX(${frac})`,
                            background: done ? '#ffbe0b' : '#00f5d4',
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!done || m.claimed}
                      onClick={() => onClaimMission(m.id)}
                      className={`min-h-[44px] sm:min-w-[144px] px-4 rounded-lg font-mono-tab font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                        m.claimed
                          ? 'bg-slate-800/70 text-slate-400 cursor-default'
                          : done
                            ? 'bg-[#ffbe0b] text-[#041216] hover:bg-[#ffd166] cursor-pointer'
                            : 'bg-slate-900 border border-slate-800 text-slate-400 cursor-default'
                      }`}
                    >
                      {m.claimed ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Claimed</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 fill-current" />
                          <span>{done ? `Claim +${m.reward}` : `+${m.reward}`}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
