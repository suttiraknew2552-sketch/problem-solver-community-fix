import React from 'react';
import { ArrowUpCircle, Award, Check, Lock, Repeat, Sparkles } from 'lucide-react';
import { SKILL_TREE_SPEC } from '../engine/cards';
import { canUpgradeSkill } from '../engine/rules';
import { GameState, SkillKey } from '../engine/types';

export const PLAYER_COLORS = [
  { bg: 'bg-sky-500', ring: 'ring-sky-300', light: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-300' },
  { bg: 'bg-rose-500', ring: 'ring-rose-300', light: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-300' },
  { bg: 'bg-amber-500', ring: 'ring-amber-300', light: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-300' },
  { bg: 'bg-violet-500', ring: 'ring-violet-300', light: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-300' },
];

interface SkillTreeBoardProps {
  state: GameState;
  canAct: boolean;
  onUpgrade: (skill: SkillKey) => void;
  onOpenEconLv1: () => void;
  onOpenEconLv2: () => void;
}

export const SkillTreeBoard: React.FC<SkillTreeBoardProps> = ({
  state,
  canAct,
  onUpgrade,
  onOpenEconLv1,
  onOpenEconLv2,
}) => {
  const activePlayer = state.players[state.currentPlayerIdx];

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            🌳 กระดานทักษะทั้ง 4 สาย (Skill Tree Board)
          </h2>
          <p className="text-xs text-slate-500">
            อัปเกรดได้ฟรี (0 AP) ด้วยแต้ม Skill PT • คนแรกที่ขึ้น Lv.3 ของแต่ละสายรับทันที{' '}
            <span className="font-bold text-amber-600">+1 VP (First-Mover)</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3.5 py-2 rounded-xl bg-violet-50 border border-violet-200 text-violet-900 text-sm font-bold">
            แต้มสกิลของ {activePlayer.name}:{' '}
            <span className="text-lg text-violet-700">{activePlayer.skillPt}</span> PT
          </div>
        </div>
      </div>

      {/* 4 Skill Tracks */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {SKILL_TREE_SPEC.map((track) => {
          const curLv = activePlayer.skills[track.key];
          const upgradeCheck = canAct
            ? canUpgradeSkill(state, state.currentPlayerIdx, track.key)
            : { allowed: false, reason: 'รอเทิร์นของคุณ' };
          const firstMoverId = state.firstMover[track.key];
          const firstMoverPlayer = firstMoverId
            ? state.players.find((p) => p.id === firstMoverId)
            : null;

          return (
            <div
              key={track.key}
              className={`rounded-2xl border-2 ${track.accentBorder} bg-white shadow-sm overflow-hidden flex flex-col`}
            >
              {/* Track Header */}
              <div
                className={`px-4 py-3 ${track.accentBg} border-b ${track.accentBorder} flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{track.icon}</span>
                  <div>
                    <h3 className={`font-display font-bold text-base ${track.accentText}`}>
                      {track.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {track.subtitle} • ระดับปัจจุบัน: Lv.{curLv}/3
                    </p>
                  </div>
                </div>

                {/* Upgrade Button (0 AP) */}
                {curLv < 3 ? (
                  <button
                    type="button"
                    disabled={!upgradeCheck.allowed}
                    onClick={() => onUpgrade(track.key)}
                    title={
                      upgradeCheck.allowed
                        ? `อัปเกรดเป็น Lv.${curLv + 1} (ใช้ ${curLv + 1} PT, 0 AP)`
                        : upgradeCheck.reason
                    }
                    className={`px-3 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-1.5 transition ${
                      upgradeCheck.allowed
                        ? 'bg-slate-900 hover:bg-slate-800 text-white shadow active:scale-95'
                        : 'bg-white/70 text-slate-400 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {upgradeCheck.allowed ? (
                      <ArrowUpCircle className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    อัปเป็น Lv.{curLv + 1} ({curLv + 1} PT)
                  </button>
                ) : (
                  <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> สูงสุด Lv.3
                  </span>
                )}
              </div>

              {/* 3 Level Cards */}
              <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                {track.levels.map((lvl) => {
                  const unlocked = curLv >= lvl.lv;
                  const playersAtLevel = state.players.filter(
                    (p) => p.skills[track.key] === lvl.lv
                  );

                  return (
                    <div
                      key={lvl.lv}
                      className={`relative rounded-xl p-3 border transition flex flex-col justify-between gap-2 ${
                        unlocked
                          ? `${track.accentBg} ${track.accentBorder} shadow-sm`
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-xs font-extrabold ${
                              unlocked ? track.accentText : 'text-slate-500'
                            }`}
                          >
                            Lv.{lvl.lv} ({lvl.cost} PT)
                          </span>
                          {lvl.lv === 3 && (
                            <span
                              title={
                                firstMoverPlayer
                                  ? `โบนัส +1 VP เป็นของ ${firstMoverPlayer.name}`
                                  : 'คนแรกที่ขึ้น Lv.3 รับ +1 VP!'
                              }
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                firstMoverPlayer
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-amber-400 text-amber-950 shadow-sm'
                              }`}
                            >
                              <Award className="w-3 h-3" />
                              {firstMoverPlayer
                                ? firstMoverPlayer.name.slice(0, 6)
                                : '+1 VP'}
                            </span>
                          )}
                        </div>
                        <div className="font-display font-bold text-xs text-slate-900">
                          {lvl.name}
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-600">
                          {lvl.desc}
                        </p>
                      </div>

                      {/* Player Markers on this level */}
                      <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between min-h-[24px]">
                        <div className="flex items-center gap-1 flex-wrap">
                          {playersAtLevel.map((p) => {
                            const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
                            return (
                              <span
                                key={p.id}
                                title={`${p.name} (Lv.${lvl.lv})`}
                                className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white ${col.bg} shadow-sm`}
                              >
                                {p.name.slice(0, 5)}
                              </span>
                            );
                          })}
                        </div>

                        {/* Quick Action Triggers for Economy Lv.1 & Lv.2 */}
                        {track.key === 'economy' &&
                          lvl.lv === 1 &&
                          unlocked &&
                          canAct && (
                            <button
                              type="button"
                              disabled={state.turn.usedEconLv1 || state.turn.endPhaseStep !== null}
                              onClick={onOpenEconLv1}
                              className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[10px] font-bold flex items-center gap-1"
                            >
                              <Repeat className="w-3 h-3" />
                              {state.turn.usedEconLv1 ? 'ใช้แล้ว' : 'สลับฟรี'}
                            </button>
                          )}

                        {track.key === 'economy' &&
                          lvl.lv === 2 &&
                          unlocked &&
                          canAct && (
                            <button
                              type="button"
                              disabled={state.turn.usedEconLv2 || state.turn.endPhaseStep !== null}
                              onClick={onOpenEconLv2}
                              className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[10px] font-bold flex items-center gap-1"
                            >
                              <Sparkles className="w-3 h-3" />
                              {state.turn.usedEconLv2 ? 'ใช้แล้ว' : 'แลกฟรี'}
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
