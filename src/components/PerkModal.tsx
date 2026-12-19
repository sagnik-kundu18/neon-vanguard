import React from 'react';
import { Sparkles, Zap } from 'lucide-react';
import { PerkDef, PerkId } from '../game/types';

interface PerkModalProps {
  level: number;
  choices: Array<PerkDef & { nextLevel: number }>;
  onSelect: (id: PerkId) => void;
}

export const PerkModal: React.FC<PerkModalProps> = ({ level, choices, onSelect }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060d]/80 backdrop-blur-sm safe-top safe-bottom safe-x">
      <div className="w-full max-w-3xl flex flex-col items-center gap-5">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 font-mono-tab text-xs font-bold tracking-[0.22em] text-[#00f5d4] uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Level {level} Upgrade</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-wider text-white mt-1">
            CHOOSE A PERK
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 w-full">
          {choices.map((perk, idx) => (
            <button
              key={perk.id}
              type="button"
              onClick={() => onSelect(perk.id)}
              className="holo-card rounded-2xl p-5 text-left flex flex-col justify-between gap-4 border min-h-[156px] cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              style={{
                borderColor: `${perk.color}88`,
                boxShadow: `0 0 26px ${perk.color}22`,
              }}
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between font-mono-tab text-[10px] font-bold tracking-widest">
                  <span style={{ color: perk.color }}>{perk.rarity}</span>
                  <span className="text-slate-400">
                    LV {perk.nextLevel}/{perk.maxLevel}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 shrink-0" style={{ color: perk.color }} />
                  <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight">
                    {perk.name}
                  </h3>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  {perk.summary(perk.nextLevel)}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-700/50 font-mono-tab text-[10px] font-bold">
                <span style={{ color: perk.color }}>TAP TO EQUIP</span>
                <span className="hidden sm:inline text-slate-500">[{idx + 1}]</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
