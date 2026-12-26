import React from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Download,
  Home,
  RotateCcw,
  Trophy,
  AlertTriangle,
} from 'lucide-react';
import {
  buildPlaytestAnalytics,
  getRankedPlayers,
} from '../engine/scoring';
import { GameState } from '../engine/types';
import {
  downloadAnalyticsCsv,
  downloadAnalyticsJson,
} from '../services/storage';
import { PLAYER_COLORS } from './SkillTreeBoard';

interface EndgameModalProps {
  state: GameState;
  onPlayAgain: () => void;
  onReturnHome: () => void;
}

export const EndgameModal: React.FC<EndgameModalProps> = ({
  state,
  onPlayAgain,
  onReturnHome,
}) => {
  const ranked = getRankedPlayers(state);
  const analytics = buildPlaytestAnalytics(state);
  const winners = ranked.filter((r) => r.rank === 1);

  return (
    <div className="min-h-screen tabletop-bg py-8 px-4 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
      >
        {/* Victory Banner */}
        <div className="bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 text-white p-6 sm:p-8 text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-lg">
            <Trophy className="w-9 h-9 text-amber-300" />
          </div>
          <div className="text-xs font-bold uppercase tracking-widest text-sky-100">
            Game Complete • Problem Solver: Community Fix!
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
            {winners.length > 1
              ? `ครองแชมป์ร่วม: ${winners.map((w) => w.player.name).join(' & ')}`
              : `ผู้ชนะคือ ${winners[0]?.player.name}!`}
          </h1>
          <p className="text-sm text-emerald-100">
            คะแนนรวมสูงสุด {winners[0]?.score.totalVp} VP • จบในรอบที่{' '}
            {state.turnNumber} (เป้าหมาย {state.targetVp} PT)
          </p>
        </div>

        <div className="p-6 space-y-6">
          {/* Scoreboard Table */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              🏆 ตารางสรุปคะแนนและ Tie-Breaker
            </h2>
            <div className="space-y-2.5">
              {ranked.map(({ rank, player, score }) => {
                const col = PLAYER_COLORS[player.colorIdx % PLAYER_COLORS.length];
                return (
                  <div
                    key={player.id}
                    className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      rank === 1
                        ? 'border-amber-400 bg-amber-50/50 shadow-sm'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-display font-extrabold text-lg shrink-0 ${
                          rank === 1
                            ? 'bg-amber-400 text-amber-950'
                            : `${col.bg} text-white`
                        }`}
                      >
                        #{rank}
                      </div>
                      <div className="space-y-1">
                        <div className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                          {player.name}
                          <span className="text-xs font-semibold text-slate-500">
                            (แก้ได้ {player.greenCards.length} ใบ)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-xs">
                          <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 font-semibold">
                            Base VP: <strong>{score.baseVp}</strong>
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                            Endgame Bonus: <strong>+{score.endgameBonus}</strong>
                          </span>
                          {score.unresolvedPenalty > 0 && (
                            <span className="px-2 py-0.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-800 font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              ID 30 ค้างแดง: -{score.unresolvedPenalty}
                            </span>
                          )}
                        </div>

                        {score.bonusDetails.length > 0 && (
                          <div className="text-[11px] text-emerald-700">
                            โบนัส:{' '}
                            {score.bonusDetails
                              .map((b) => `${b.label} (+${b.vp})`)
                              .join(' • ')}
                          </div>
                        )}

                        <div className="text-[11px] text-slate-500">
                          Tie-Breaker: ผลรวมสกิล {score.totalSkillLevels} • ขั้นสูงเหลือ{' '}
                          {score.remainingAdvanced} • ทั่วไปเหลือ {score.remainingBasic}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-slate-500">
                        Total VP
                      </div>
                      <div className="font-display text-3xl font-extrabold text-slate-900">
                        {score.totalVp}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Playtest Analytics Summary */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-sky-600" />
                Playtest Analytics (สถิติสำหรับปรับบาลานซ์เกม)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadAnalyticsCsv(analytics)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadAnalyticsJson(state, analytics)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                <div className="text-[11px] text-slate-500">จำนวนรอบทั้งหมด</div>
                <div className="font-display text-lg font-bold text-slate-900">
                  {analytics.totalTurns} รอบ
                </div>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                <div className="text-[11px] text-slate-500">การ์ดที่ถูกแก้รวม</div>
                <div className="font-display text-lg font-bold text-emerald-700">
                  {analytics.totalCardsSolved} ใบ
                </div>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                <div className="text-[11px] text-slate-500">หมวดยอดนิยม</div>
                <div className="font-display text-lg font-bold text-sky-700">
                  {analytics.mostSolvedCategory}
                </div>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                <div className="text-[11px] text-slate-500">สายสกิลผู้ชนะ</div>
                <div className="font-display text-sm font-bold text-violet-700 truncate">
                  {analytics.winners[0]?.topSkillTracks.join(', ') || 'สมดุล'}
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onReturnHome}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-display font-bold text-sm flex items-center gap-1.5 transition"
            >
              <Home className="w-4 h-4" /> กลับหน้าหลัก
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 text-white font-display font-bold text-sm shadow flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-4 h-4" /> เล่นเกมใหม่อีกครั้ง
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
