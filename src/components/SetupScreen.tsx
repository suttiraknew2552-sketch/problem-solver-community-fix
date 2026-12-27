import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Home, Sparkles } from 'lucide-react';
import { BASIC_RESOURCES, getCard, RESOURCE_META } from '../engine/cards';
import { BasicResourceKey, GameState } from '../engine/types';
import { GameCard } from './GameCard';
import { PLAYER_COLORS } from './SkillTreeBoard';

interface SetupScreenProps {
  state: GameState;
  canAct: boolean;
  onPickResource: (res: BasicResourceKey) => void;
  onDraftCard: (cardId: number) => void;
  onInspectCard: (cardId: number, face: 'front' | 'back') => void;
  onExitHome: () => void;
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  state,
  canAct,
  onPickResource,
  onDraftCard,
  onInspectCard,
  onExitHome,
}) => {
  const activePlayer = state.players[state.currentPlayerIdx];
  const activeCol = PLAYER_COLORS[activePlayer.colorIdx % PLAYER_COLORS.length];

  return (
    <div className="min-h-screen tabletop-bg py-5 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Setup Header */}
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl ${activeCol.bg} text-white font-display font-bold text-lg flex items-center justify-center shadow`}
            >
              P{state.currentPlayerIdx + 1}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-bold">
                  Setup: แจกการ์ด 1★ ครบแล้ว → เลือกทรัพยากรตั้งต้น 2 ชิ้น
                </span>
                <span className="text-xs text-slate-500 font-semibold">
                  เป้าหมาย {state.targetVp} PT
                </span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                ตาของ {activePlayer.name}
                {activePlayer.isBot ? ' 🤖 (AI กำลังเลือก...)' : ''}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitHome}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <Home className="w-4 h-4" /> หน้าหลัก
          </button>
        </div>

        {/* STAGE 1 (Patch v1.1): VIEW DEALT 3 CARDS & PICK 2 DISTINCT BASIC RESOURCES */}
        {state.setupStage === 'resources' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* Show Active Player's 3 Dealt Problem Cards First (Anti-Soft-Lock) */}
            <div className="bg-gradient-to-br from-rose-50/90 via-white to-amber-50/40 rounded-3xl shadow-sm border-2 border-rose-200 p-5 space-y-3">
              <div className="text-center space-y-1">
                <h3 className="font-display text-lg font-bold text-rose-800">
                  🃏 การ์ดปัญหา ★ (1 ดาว) ที่ {activePlayer.name} ได้รับ (แจกวนตามเข็มนาฬิกา)
                </h3>
                <p className="text-xs text-slate-600">
                  เช็กดีบัฟและต้นทุนของการ์ดทั้ง 3 ใบก่อน แล้วค่อยเลือกทรัพยากรตั้งต้นด้านล่างเพื่อป้องกันการติด Soft Lock!
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-4">
                {activePlayer.redCards.map((cid) => (
                  <GameCard
                    key={cid}
                    cardId={cid}
                    face="front"
                    compact
                    onInspect={onInspectCard}
                  />
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl shadow-md border border-slate-200 p-6 space-y-5">
              <div className="text-center space-y-1">
                <h3 className="font-display text-xl font-bold text-slate-900">
                  เลือกทรัพยากรทั่วไปฟรี 2 ชิ้น (ห้ามซ้ำชนิดกัน)
                </h3>
                <p className="text-sm text-slate-500">
                  {activePlayer.name} เลือกไปแล้ว{' '}
                  <strong>{activePlayer.setupResPicked} / 2</strong> ชิ้น
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
                {BASIC_RESOURCES.map((res) => {
                  const meta = RESOURCE_META[res];
                  const alreadyPicked = activePlayer.setupResTypes.includes(res);
                  const disabled =
                    !canAct || alreadyPicked || state.supply[res] <= 0;

                  return (
                    <button
                      key={res}
                      type="button"
                      disabled={disabled}
                      onClick={() => onPickResource(res)}
                      className={`relative rounded-2xl p-5 border-2 text-center transition-all flex flex-col items-center gap-2 ${
                        alreadyPicked
                          ? 'border-emerald-500 bg-emerald-50'
                          : disabled
                            ? 'border-slate-200 bg-slate-50 opacity-50 cursor-not-allowed'
                            : 'border-slate-200 bg-white hover:border-sky-400 hover:shadow-lg hover:-translate-y-1'
                      }`}
                    >
                      {alreadyPicked && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 absolute top-2.5 right-2.5" />
                      )}
                      <span className="text-4xl">{meta.icon}</span>
                      <div className="font-display font-bold text-base text-slate-900">
                        {meta.thName}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                        กองกลางเหลือ {state.supply[res]}/20
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* STAGE 2: SNAKE DRAFT */}
        {state.setupStage === 'snake_draft' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* Snake Draft Order Visualization */}
            <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  ลำดับ Snake Draft (ไป-กลับ 3 รอบ เพื่อความยุติธรรม)
                </span>
                <span>
                  ขั้นตอน {state.draftStep + 1} / {state.draftOrder.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {state.draftOrder.map((pIdx, stepIdx) => {
                  const p = state.players[pIdx];
                  const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
                  const isCurrent = stepIdx === state.draftStep;
                  const isDone = stepIdx < state.draftStep;
                  return (
                    <React.Fragment key={stepIdx}>
                      <div
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap border transition ${
                          isCurrent
                            ? `${col.bg} text-white border-transparent ring-2 ring-offset-1 ${col.ring} scale-105 shadow`
                            : isDone
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 opacity-70'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {isDone ? '✓ ' : ''}
                        {p.name}
                      </div>
                      {stepIdx < state.draftOrder.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* 1-Star Market Cards to Draft */}
            <div className="bg-white rounded-3xl shadow-md border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    เลือกการ์ดปัญหา ★ (1 ดาว) เข้าเมืองของคุณ ({activePlayer.redCards.length}/3 ใบ)
                  </h3>
                  <p className="text-xs text-slate-500">
                    คลิกที่การ์ดเพื่อดราฟต์เข้าเมือง (กองจั่ว ★ เหลือ {state.decks[1].length} ใบ) • คลิกไอคอนดวงตาเพื่อดูด้านหลังสีเขียวก่อนเลือก!
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-5">
                {state.market[1].map((cid) => (
                  <GameCard
                    key={cid}
                    cardId={cid}
                    face="front"
                    selectable={canAct}
                    selectLabel="ดราฟต์การ์ดนี้"
                    onSelect={() => onDraftCard(cid)}
                    onInspect={onInspectCard}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* All Players Setup Progress */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {state.players.map((p, i) => {
            const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
            const isTurn = i === state.currentPlayerIdx;
            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-white p-3.5 border-2 transition ${
                  isTurn ? `${col.border} shadow-md` : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-display font-bold text-sm text-slate-900">
                    {p.name}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    การ์ด {p.redCards.length}/3
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 mb-2">
                  {BASIC_RESOURCES.filter((r) => p.res[r] > 0).map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 text-xs font-bold"
                    >
                      {RESOURCE_META[r].icon}x{p.res[r]}
                    </span>
                  ))}
                  {p.setupResPicked === 0 && (
                    <span className="text-[11px] text-slate-400">
                      ยังไม่ได้เลือกทรัพยากร
                    </span>
                  )}
                </div>
                {p.redCards.length > 0 && (
                  <div className="space-y-1">
                    {p.redCards.map((cid) => (
                      <div
                        key={cid}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 font-semibold truncate border border-rose-200/70"
                      >
                        ★ #{cid} {getCard(cid).frontName}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
