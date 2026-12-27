import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Flag,
  Home,
  LayoutGrid,
  ScrollText,
  Sparkles,
  Store,
  Trees,
  Volume2,
  VolumeX,
  Zap,
  Shield,
} from 'lucide-react';
import {
  ADVANCED_RESOURCES,
  ALL_RESOURCES,
  BASIC_RESOURCES,
  getCard,
  MAX_HAND_SIZE,
  RESOURCE_META,
} from '../engine/cards';
import {
  canFarmResource,
  canSolveCard,
  canSwapProblemCard,
  canTapGreenCard,
  canToggleIgnoreDebuff,
  getCentralExchangeBasicCost,
  getEffectiveSolveCost,
  getHandCount,
  getSolveApCost,
  getTapApCost,
  hasActiveDebuff,
} from '../engine/rules';
import { calculateScoreBreakdown } from '../engine/scoring';
import {
  AdvancedResourceKey,
  BasicResourceKey,
  GameState,
  ResourceKey,
  SkillKey,
  StarLevel,
  TapCardOptions,
} from '../engine/types';
import { GameCard } from './GameCard';
import { PLAYER_COLORS, SkillTreeBoard } from './SkillTreeBoard';
import {
  EndDiscardModal,
  EconLv1Modal,
  ExchangeModal,
  HealthRefundModal,
  SwapProblemModal,
  TapChoiceModal,
} from './ActionModals';

interface GameBoardProps {
  state: GameState;
  myPlayerId: string | null; // null in local mode
  isHost: boolean;
  muted: boolean;
  flippingCardId: number | null;
  toastMessage: string | null;
  onToggleMute: () => void;
  onFarm: (res: BasicResourceKey) => void;
  onSolve: (cardId: number, refund?: 'water' | 'human') => void;
  onSwapProblem: (
    redCardId: number,
    marketStar: StarLevel,
    marketCardId: number
  ) => void;
  onTapGreen: (cardId: number, options?: TapCardOptions) => void;
  onCentralExchange: (
    payBasic: Partial<Record<BasicResourceKey, number>>,
    targetAdv: AdvancedResourceKey
  ) => void;
  onUpgradeSkill: (skill: SkillKey) => void;
  onUseEconLv1: (give: BasicResourceKey, get: BasicResourceKey) => void;
  onUseEconLv2: (
    payBasic: Partial<Record<BasicResourceKey, number>>,
    targetAdv: AdvancedResourceKey
  ) => void;
  onToggleIgnore: (cardId: number) => void;
  onTuck: (cardId: number, res: ResourceKey) => void;
  onUntuck: (cardId: number, res: ResourceKey) => void;
  onEndTurn: () => void;
  onSubmitDiscard: (discards: Partial<Record<BasicResourceKey, number>>) => void;
  onPickRefill: (star: StarLevel, cardId: number) => void;
  onConvertToBot?: (playerId: string) => void;
  onInspectCard: (cardId: number, face: 'front' | 'back') => void;
  onExitHome: () => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  state,
  myPlayerId,
  isHost,
  muted,
  flippingCardId,
  toastMessage,
  onToggleMute,
  onFarm,
  onSolve,
  onSwapProblem,
  onTapGreen,
  onCentralExchange,
  onUpgradeSkill,
  onUseEconLv1,
  onUseEconLv2,
  onToggleIgnore,
  onTuck,
  onUntuck,
  onEndTurn,
  onSubmitDiscard,
  onPickRefill,
  onConvertToBot,
  onInspectCard,
  onExitHome,
}) => {
  const activePlayer = state.players[state.currentPlayerIdx];
  const [viewedPlayerIdx, setViewedPlayerIdx] = useState(state.currentPlayerIdx);
  const [activeTab, setActiveTab] = useState<
    'city' | 'market' | 'skills' | 'logs'
  >('city');

  // Modals
  const [exchangeModal, setExchangeModal] = useState<null | 'central' | 'econLv2'>(null);
  const [showEconLv1, setShowEconLv1] = useState(false);
  const [tapChoiceCardId, setTapChoiceCardId] = useState<number | null>(null);
  const [healthRefundCardId, setHealthRefundCardId] = useState<number | null>(null);
  const [swapRedCardId, setSwapRedCardId] = useState<number | null>(null);

  // Follow active player automatically on turn change
  useEffect(() => {
    setViewedPlayerIdx(state.currentPlayerIdx);
  }, [state.currentPlayerIdx]);

  // Automatically focus Market tab when entering End Phase Refill
  useEffect(() => {
    if (state.turn.endPhaseStep === 'refill') {
      setActiveTab('market');
    }
  }, [state.turn.endPhaseStep]);

  const canAct =
    !activePlayer.isBot &&
    (state.mode === 'local' || activePlayer.id === myPlayerId);

  const viewedPlayer = state.players[viewedPlayerIdx] ?? activePlayer;
  const isViewingActive = viewedPlayerIdx === state.currentPlayerIdx;
  const isRefillPhase = state.turn.endPhaseStep === 'refill';

  const handleTapClick = (cardId: number) => {
    const card = getCard(cardId);
    const needsModal =
      Boolean(card.tapExtraCost?.anyBasicCount) ||
      Boolean(card.tapChoice) ||
      Boolean(card.isShieldAction) ||
      Boolean(card.isSmartCityAi);
    if (needsModal) {
      setTapChoiceCardId(cardId);
    } else {
      onTapGreen(cardId, {});
    }
  };

  const handleSolveClick = (cardId: number) => {
    if (activePlayer.skills.health >= 3) {
      setHealthRefundCardId(cardId);
    } else {
      onSolve(cardId);
    }
  };

  const activeDebuffIds = viewedPlayer.redCards.filter((id) =>
    hasActiveDebuff(viewedPlayer, id)
  );
  const ownPlayer =
    state.mode === 'online' && myPlayerId
      ? state.players.find((p) => p.id === myPlayerId) ?? activePlayer
      : activePlayer;
  const ownHandCount = getHandCount(ownPlayer);

  return (
    <div className="min-h-screen tabletop-bg pb-16">
      {/* FLOATING TOAST */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl bg-slate-900/95 text-white text-xs sm:text-sm font-bold shadow-2xl border border-white/15 backdrop-blur-md"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP NAVIGATION / HUD BAR */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Game Identity & Round */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onExitHome}
              title="กลับหน้าหลัก"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              <Home className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm sm:text-base text-slate-900">
                  Community Fix!
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold">
                  รอบ {state.turnNumber}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                  เป้า {state.targetVp} PT
                </span>
                {state.mode === 'online' && state.roomCode && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-mono text-[11px] font-bold">
                    Room: {state.roomCode}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500">
                เทิร์นของ{' '}
                <strong className="text-slate-800">{activePlayer.name}</strong>
                {activePlayer.isBot && ' 🤖 (AI กำลังคิด...)'}
                {state.mode === 'online' && !canAct && !activePlayer.isBot && ' (รอผู้เล่นอื่น)'}
              </div>
            </div>
          </div>

          {/* Center: AP Counter Pill */}
          <div className="flex items-center gap-2">
            <div
              className={`px-4 py-1.5 rounded-2xl border-2 flex items-center gap-2 shadow-sm ${
                hasActiveDebuff(activePlayer, 26)
                  ? 'bg-rose-50 border-rose-400 text-rose-800'
                  : 'bg-sky-50 border-sky-300 text-sky-900'
              }`}
            >
              <Zap className="w-4 h-4 fill-current text-amber-500" />
              <span className="font-display font-extrabold text-base">
                {state.turn.ap} / {state.turn.maxAp} AP
              </span>
              {hasActiveDebuff(activePlayer, 26) && (
                <span className="text-[10px] font-bold bg-rose-600 text-white px-1.5 py-0.5 rounded-full">
                  ID26 ล็อก 2 AP
                </span>
              )}
            </div>

            {canAct && state.turn.endPhaseStep === null && (
              <button
                type="button"
                onClick={onEndTurn}
                className="px-4 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-white font-display font-bold text-xs sm:text-sm shadow transition flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                จบเทิร์น
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4 text-sky-600" />
              )}
            </button>
          </div>
        </div>

        {/* FINAL ROUND WARNING BANNER */}
        {state.finalRoundTriggeredBy !== null && (
          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2">
            <Flag className="w-3.5 h-3.5" />
            ประกาศรอบสุดท้ายแล้ว! ({state.players[state.finalRoundTriggeredBy]?.name} ทำแต้มถึง {state.targetVp} PT) — เล่นจนครบเทิร์นของ {state.players[state.players.length - 1]?.name} แล้วจบเกม!
          </div>
        )}

        {/* REFILL PROMPT BANNER */}
        {isRefillPhase && (
          <div className="bg-sky-600 text-white text-xs sm:text-sm font-bold py-2 px-4 text-center animate-pulse">
            📥 ขั้นตอนจบเทิร์น (Refill): {activePlayer.name} ต้องเลือกการ์ดปัญหาจากตลาดเพิ่มเข้าเมืองให้ครบ 3 ใบ (ตอนนี้มี {activePlayer.redCards.length}/3 ใบ)
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* PLAYERS STRIP (Live Score Preview + Switch Viewed City) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {state.players.map((p, idx) => {
            const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
            const score = calculateScoreBreakdown(p);
            const isCurrent = idx === state.currentPlayerIdx;
            const isViewed = idx === viewedPlayerIdx;

            return (
              <div
                key={p.id}
                onClick={() => setViewedPlayerIdx(idx)}
                className={`cursor-pointer rounded-2xl bg-white p-3 border-2 transition-all ${
                  isCurrent
                    ? `${col.border} ring-2 ${col.ring} shadow-md`
                    : isViewed
                      ? 'border-slate-500 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl ${col.bg} text-white font-display font-bold text-xs flex items-center justify-center shrink-0`}
                    >
                      {p.isBot ? <Bot className="w-3.5 h-3.5" /> : `P${idx + 1}`}
                    </span>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs sm:text-sm text-slate-900 truncate flex items-center gap-1">
                        {p.name}
                        {isCurrent && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        แดง {p.redCards.length} • เขียว {p.greenCards.length} •{' '}
                        <strong className="text-violet-700">{p.skillPt} PT</strong>
                      </div>
                    </div>
                  </div>

                  {/* Live Score Preview */}
                  <div className="text-right shrink-0">
                    <div className="font-display font-extrabold text-base text-slate-900 leading-none">
                      {score.baseVp}{' '}
                      <span className="text-[10px] font-semibold text-slate-500">
                        VP
                      </span>
                    </div>
                    <div
                      title="คะแนนคาดการณ์เมื่อจบเกม (รวม Endgame Bonus และหัก ID 30)"
                      className={`text-[10px] font-bold mt-0.5 ${
                        score.totalVp > score.baseVp
                          ? 'text-emerald-600'
                          : score.totalVp < score.baseVp
                            ? 'text-rose-600'
                            : 'text-slate-400'
                      }`}
                    >
                      จบเกม ≈ {score.totalVp}
                    </div>
                  </div>
                </div>

                {/* Compact Resource Bar (Point #5: Only show on OTHER players; own player's hand is moved below Farm bar) */}
                {p.id !== ownPlayer.id && (
                  <div className="flex flex-wrap gap-1">
                    {ALL_RESOURCES.map((r) => {
                      const qty = p.res[r];
                      const meta = RESOURCE_META[r];
                      return (
                        <span
                          key={r}
                          title={`${meta.thName}: ${qty}`}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                            qty > 0
                              ? `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                              : 'bg-slate-50 text-slate-300 border-slate-100'
                          }`}
                        >
                          {meta.icon}
                          {qty}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Online Host Control: Convert disconnected player to AI Bot */}
                {state.mode === 'online' &&
                  isHost &&
                  !p.isBot &&
                  p.id !== myPlayerId &&
                  onConvertToBot && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onConvertToBot(p.id);
                      }}
                      className="mt-2 w-full py-1 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-700 text-[10px] font-bold"
                    >
                      🤖 Host: สลับคนนี้เป็น AI Bot แทน
                    </button>
                  )}
              </div>
            );
          })}
        </div>

        {/* CENTRAL SUPPLY & FARM BAR (Basic 20 each, Advanced 10 each) */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-sm text-slate-900">
                📦 คลังทรัพยากรกองกลาง (ทั่วไป 20/ชนิด • ขั้นสูง 10/ชนิด)
              </span>
              {activePlayer.skills.community >= 2 &&
                state.turn.farmCount === 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    🌾 เกษตร Lv.2: ฟาร์มแรกได้ x2!
                  </span>
                )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {/* 4 Basic Resources (Clickable to Farm 1 AP!) */}
            {BASIC_RESOURCES.map((res) => {
              const meta = RESOURCE_META[res];
              const check = canAct
                ? canFarmResource(state, state.currentPlayerIdx, res)
                : { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
              const supplyQty = state.supply[res];

              return (
                <button
                  key={res}
                  type="button"
                  disabled={!check.allowed}
                  onClick={() => onFarm(res)}
                  title={
                    check.allowed
                      ? `คลิกเพื่อฟาร์ม ${meta.thName} (1 AP)`
                      : check.reason
                  }
                  className={`group relative rounded-2xl p-2.5 border-2 text-left transition-all ${
                    check.allowed
                      ? `${meta.bgClass} ${meta.borderClass} hover:shadow-md hover:-translate-y-0.5 active:scale-95`
                      : 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{meta.icon}</span>
                    <span
                      className={`text-xs font-extrabold px-1.5 py-0.5 rounded-md ${
                        supplyQty === 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-white/80 text-slate-800'
                      }`}
                    >
                      {supplyQty}/20
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-display font-bold text-xs text-slate-900">
                      {meta.thName}
                    </span>
                    <span className="text-[10px] font-bold text-sky-700">
                      {check.allowed
                        ? supplyQty === 0
                          ? '🧲 ดึงจากเพื่อน'
                          : '+ฟาร์ม'
                        : 'ล็อก'}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* 3 Advanced Resources (Display supply count) */}
            {ADVANCED_RESOURCES.map((res) => {
              const meta = RESOURCE_META[res];
              const supplyQty = state.supply[res];
              return (
                <div
                  key={res}
                  className={`rounded-2xl p-2.5 border ${meta.bgClass} ${meta.borderClass}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{meta.icon}</span>
                    <span
                      className={`text-xs font-extrabold px-1.5 py-0.5 rounded-md ${
                        supplyQty === 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-white/80 text-slate-800'
                      }`}
                    >
                      {supplyQty}/10
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-display font-bold text-xs text-slate-900">
                      {meta.thName}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      ขั้นสูง
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* WORKSPACE NAVIGATION TABS + OWN PLAYER RESOURCE HAND + EXCHANGE (QoL Patch v1.1) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('city')}
              className={`px-4 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'city'
                  ? 'bg-slate-900 text-white shadow'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              เมืองของ {viewedPlayer.name} ({viewedPlayer.redCards.length}🔴 /{' '}
              {viewedPlayer.greenCards.length}🟢)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('market')}
              className={`px-4 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'market'
                  ? 'bg-sky-600 text-white shadow'
                  : isRefillPhase
                    ? 'bg-sky-100 text-sky-900 ring-2 ring-sky-400 animate-pulse'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Store className="w-4 h-4" />
              ตลาดปัญหา (
              {state.market[1].length +
                state.market[2].length +
                state.market[3].length}
              )
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('skills')}
              className={`px-4 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'skills'
                  ? 'bg-emerald-600 text-white shadow'
                  : activePlayer.skillPt > 0
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-md animate-pulse'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Trees className="w-4 h-4" />
              Skill Tree ({activePlayer.skillPt} PT)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-4 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'logs'
                  ? 'bg-slate-900 text-white shadow'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ScrollText className="w-4 h-4" />
              บันทึกเกม ({state.logs.length})
            </button>
          </div>

          {/* Own Player's Resource Hand + Exchange Button to the right (Comments 1 & 2) */}
          <div className="flex flex-wrap items-center gap-2 bg-white px-3 py-2 rounded-2xl border border-slate-200 shadow-sm">
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                ownHandCount >= MAX_HAND_SIZE
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : 'bg-slate-100 text-slate-700'
              }`}
              title={`ถือทรัพยากรในมือได้สูงสุด ${MAX_HAND_SIZE} ชิ้น`}
            >
              มือ {ownHandCount}/{MAX_HAND_SIZE}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {ALL_RESOURCES.map((r) => {
                const qty = ownPlayer.res[r];
                const meta = RESOURCE_META[r];
                return (
                  <span
                    key={r}
                    title={`${meta.thName}: ${qty}`}
                    className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${
                      qty > 0
                        ? `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                        : 'bg-slate-50 text-slate-300 border-slate-100'
                    }`}
                  >
                    {meta.icon}
                    {qty}
                  </span>
                );
              })}
            </div>

            <div className="h-5 w-px bg-slate-200 hidden sm:block" />

            <button
              type="button"
              disabled={
                !canAct ||
                state.turn.endPhaseStep !== null ||
                state.turn.ap < 1
              }
              onClick={() => setExchangeModal('central')}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 disabled:opacity-45 border border-amber-300 text-amber-900 font-display font-bold text-xs flex items-center gap-1.5 transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              แลกกองกลาง ({getCentralExchangeBasicCost(activePlayer)}→1, 1 AP)
            </button>

            {activePlayer.skills.economy >= 1 && (
              <button
                type="button"
                disabled={
                  !canAct ||
                  state.turn.usedEconLv1 ||
                  state.turn.endPhaseStep !== null
                }
                onClick={() => setShowEconLv1(true)}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 border border-emerald-300 text-emerald-900 font-bold text-xs transition"
              >
                💱 Lv.1 {state.turn.usedEconLv1 ? '(ใช้แล้ว)' : '(0 AP)'}
              </button>
            )}

            {activePlayer.skills.economy >= 2 && (
              <button
                type="button"
                disabled={
                  !canAct ||
                  state.turn.usedEconLv2 ||
                  state.turn.endPhaseStep !== null
                }
                onClick={() => setExchangeModal('econLv2')}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 border border-emerald-300 text-emerald-900 font-bold text-xs transition"
              >
                🏦 Lv.2 {state.turn.usedEconLv2 ? '(ใช้แล้ว)' : '(0 AP)'}
              </button>
            )}
          </div>
        </div>

        {/* ==================== TAB: PLAYER CITY BOARD ==================== */}
        {activeTab === 'city' && (
          <div className="space-y-5">
            {!isViewingActive && (
              <div className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center justify-between">
                <span>👀 คุณกำลังส่องดูเมืองของ {viewedPlayer.name} (โหมดดูอย่างเดียว)</span>
                <button
                  type="button"
                  onClick={() => setViewedPlayerIdx(state.currentPlayerIdx)}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold"
                >
                  กลับเมืองของ {activePlayer.name}
                </button>
              </div>
            )}

            {/* RED PROBLEM ZONE */}
            <section className="rounded-3xl bg-gradient-to-br from-rose-50/90 via-white to-rose-50/40 border-2 border-rose-200/90 p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-rose-800 flex items-center gap-2">
                    🚨 โซนปัญหาในเมือง (Red Problem Zone • {viewedPlayer.redCards.length}/3)
                  </h2>
                  <p className="text-xs text-rose-700/80">
                    จ่ายทรัพยากรตามต้นทุนสุทธิเพื่อพลิกการ์ดเป็นโครงสร้างพื้นฐานสีเขียว หรือใช้ 3 AP สับเปลี่ยนกับตลาดกลางหากติดขัด
                  </p>
                </div>

                {/* Top-Right of Red Problem Zone: Active Debuffs with Exact Effects (Comment #4) + Health Ignore count */}
                <div className="flex flex-col items-end gap-1.5 max-w-md">
                  {activeDebuffIds.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {activeDebuffIds.map((id) => {
                        const c = getCard(id);
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-100/95 border border-rose-300 text-rose-900 text-[11px] font-bold shadow-sm"
                          >
                            <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                            <span>
                              #{id}: {c.debuffDesc}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {viewedPlayer.skills.health >= 2 && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-100 border border-sky-300 text-sky-900 text-xs font-bold">
                      <Shield className="w-3.5 h-3.5" />
                      เพิกเฉยดีบัฟได้ {viewedPlayer.ignoredDebuffs.length}/
                      {viewedPlayer.skills.health >= 3 ? 2 : 1} ใบ
                    </span>
                  )}
                </div>
              </div>

              {viewedPlayer.redCards.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border-2 border-dashed border-rose-200 bg-white/60 text-slate-400 font-semibold text-sm">
                  ✨ ไม่มีปัญหาค้างในเมืองตอนนี้! (จะรับเพิ่มจากตลาดตอนจบเทิร์น)
                </div>
              ) : (
                <div className="flex flex-wrap gap-5 justify-center sm:justify-start">
                  {viewedPlayer.redCards.map((cid) => {
                    const effCost = getEffectiveSolveCost(viewedPlayer, cid);
                    const solveAp = getSolveApCost(state, viewedPlayerIdx, cid);
                    const solveCheck =
                      canAct && isViewingActive
                        ? canSolveCard(state, state.currentPlayerIdx, cid)
                        : { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
                    const swapCheck =
                      canAct && isViewingActive
                        ? canSwapProblemCard(state, state.currentPlayerIdx, cid)
                        : { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
                    const ignoreCheck =
                      canAct && isViewingActive
                        ? canToggleIgnoreDebuff(state, state.currentPlayerIdx, cid)
                        : { allowed: false, reason: 'ต้องมีสุขภาพ Lv.2+' };

                    return (
                      <GameCard
                        key={cid}
                        cardId={cid}
                        face="front"
                        isFlippingToSolved={flippingCardId === cid}
                        effectiveCost={effCost}
                        solveApCost={solveAp}
                        canSolve={solveCheck.allowed && flippingCardId === null}
                        solveDisabledReason={solveCheck.reason}
                        onSolve={
                          isViewingActive
                            ? () => handleSolveClick(cid)
                            : undefined
                        }
                        canSwap={swapCheck.allowed && flippingCardId === null}
                        swapDisabledReason={swapCheck.reason}
                        onSwap={
                          isViewingActive
                            ? () => setSwapRedCardId(cid)
                            : undefined
                        }
                        isIgnoredDebuff={viewedPlayer.ignoredDebuffs.includes(cid)}
                        isShieldedDebuff={viewedPlayer.activeShielded.includes(cid)}
                        canToggleIgnore={ignoreCheck.allowed}
                        ignoreDisabledReason={ignoreCheck.reason}
                        onToggleIgnore={
                          isViewingActive && viewedPlayer.skills.health >= 2
                            ? () => onToggleIgnore(cid)
                            : undefined
                        }
                        onInspect={onInspectCard}
                      />
                    );
                  })}
                </div>
              )}
            </section>

            {/* GREEN INFRASTRUCTURE ZONE */}
            <section className="rounded-3xl bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/40 border-2 border-emerald-200/90 p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-emerald-800 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-600" />
                    โซนโครงสร้างพื้นฐานที่แก้แล้ว (Green Solved Zone • {viewedPlayer.greenCards.length} ใบ)
                  </h2>
                  <p className="text-xs text-emerald-700/80">
                    กดใช้งานการ์ด Active เพื่อผลิตทรัพยากร หรือวางโทเคนใต้การ์ด Passive (ID 17, 28, 29, 30, 32) ฟรี 0 AP
                  </p>
                </div>
                {viewedPlayer.skills.tech >= 2 &&
                  isViewingActive &&
                  !state.turn.usedTechLv2 && (
                    <span className="px-3 py-1 rounded-full bg-sky-100 border border-sky-300 text-sky-900 text-xs font-bold">
                      ⚙️ เทคโนโลยี Lv.2: การ์ด 1★ ใบแรกของเทิร์นฟรี 0 AP!
                    </span>
                  )}
              </div>

              {viewedPlayer.greenCards.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border-2 border-dashed border-emerald-200 bg-white/60 text-slate-400 font-semibold text-sm">
                  ยังไม่มีโครงสร้างพื้นฐานในเมือง — แก้ปัญหาสีแดงเพื่อพลิกการ์ดมาที่นี่!
                </div>
              ) : (
                <div className="flex flex-wrap gap-5 justify-center sm:justify-start">
                  {viewedPlayer.greenCards.map((inst) => {
                    const tapAp = getTapApCost(state, viewedPlayerIdx, inst.id, false);
                    const tapCheck =
                      canAct && isViewingActive
                        ? canTapGreenCard(state, state.currentPlayerIdx, inst.id, false)
                        : { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };

                    return (
                      <GameCard
                        key={inst.id}
                        cardId={inst.id}
                        face="back"
                        greenInstance={inst}
                        tapApCost={tapAp}
                        canTap={tapCheck.allowed}
                        tapDisabledReason={tapCheck.reason}
                        onTap={
                          isViewingActive
                            ? () => handleTapClick(inst.id)
                            : undefined
                        }
                        canTuck={
                          canAct &&
                          isViewingActive &&
                          state.turn.endPhaseStep === null
                        }
                        playerRes={viewedPlayer.res}
                        onTuck={(res) => onTuck(inst.id, res)}
                        onUntuck={(res) => onUntuck(inst.id, res)}
                        onInspect={onInspectCard}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB: PROBLEM MARKET ==================== */}
        {activeTab === 'market' && (
          <div className="space-y-4">
            {([1, 2, 3] as StarLevel[]).map((star) => (
              <section
                key={star}
                className={`rounded-3xl bg-white border-2 p-4 sm:p-5 shadow-sm space-y-3 ${
                  isRefillPhase
                    ? 'border-sky-400 ring-2 ring-sky-200'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-base text-slate-900">
                      {'★'.repeat(star)} ปัญหาระดับ {star} ดาว
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                      {star === 1 ? '1 VP • 1 PT' : star === 2 ? '2 VP • 2 PT' : '4 VP • 3 PT'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    กองจั่วเหลือ {state.decks[star].length} ใบ
                  </span>
                </div>

                {state.market[star].length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed rounded-2xl">
                    การ์ดระดับ {star} ดาวในตลาดหมดแล้ว
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-4 justify-center sm:justify-start">
                    {state.market[star].map((cid) => (
                      <GameCard
                        key={cid}
                        cardId={cid}
                        face="front"
                        compact
                        selectable={isRefillPhase && canAct}
                        selectLabel="หยิบเข้าเมือง"
                        onSelect={() => onPickRefill(star, cid)}
                        onInspect={onInspectCard}
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}

        {/* ==================== TAB: SKILL TREE BOARD ==================== */}
        {activeTab === 'skills' && (
          <SkillTreeBoard
            state={state}
            canAct={canAct && state.turn.endPhaseStep === null}
            onUpgrade={onUpgradeSkill}
            onOpenEconLv1={() => setShowEconLv1(true)}
            onOpenEconLv2={() => setExchangeModal('econLv2')}
          />
        )}

        {/* ==================== TAB: ACTIVITY LOGS ==================== */}
        {activeTab === 'logs' && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              📜 บันทึกเหตุการณ์ในเกม (Activity Log)
            </h2>
            <div className="max-h-[480px] overflow-y-auto space-y-1.5 pr-1">
              {state.logs.map((line, i) => (
                <div
                  key={i}
                  className="text-xs sm:text-sm text-slate-700 bg-slate-50 rounded-xl px-3.5 py-2 border border-slate-200/70"
                >
                  {line}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* ==================== INTERACTIVE ACTION MODALS ==================== */}
      {exchangeModal && (
        <ExchangeModal
          mode={exchangeModal}
          state={state}
          onConfirm={(payBasic, targetAdv) => {
            if (exchangeModal === 'central') {
              onCentralExchange(payBasic, targetAdv);
            } else {
              onUseEconLv2(payBasic, targetAdv);
            }
            setExchangeModal(null);
          }}
          onClose={() => setExchangeModal(null)}
        />
      )}

      {showEconLv1 && (
        <EconLv1Modal
          state={state}
          onConfirm={(give, get) => {
            onUseEconLv1(give, get);
            setShowEconLv1(false);
          }}
          onClose={() => setShowEconLv1(false)}
        />
      )}

      {tapChoiceCardId !== null && (
        <TapChoiceModal
          cardId={tapChoiceCardId}
          state={state}
          onConfirm={(opts) => {
            onTapGreen(tapChoiceCardId, opts);
            setTapChoiceCardId(null);
          }}
          onClose={() => setTapChoiceCardId(null)}
        />
      )}

      {healthRefundCardId !== null && (
        <HealthRefundModal
          cardId={healthRefundCardId}
          state={state}
          onConfirm={(refund) => {
            const cid = healthRefundCardId;
            setHealthRefundCardId(null);
            onSolve(cid, refund);
          }}
          onClose={() => setHealthRefundCardId(null)}
        />
      )}

      {swapRedCardId !== null && (
        <SwapProblemModal
          redCardId={swapRedCardId}
          state={state}
          onConfirm={(marketStar, marketCardId) => {
            onSwapProblem(swapRedCardId, marketStar, marketCardId);
            setSwapRedCardId(null);
          }}
          onClose={() => setSwapRedCardId(null)}
        />
      )}

      {state.turn.endPhaseStep === 'discard' && canAct && (
        <EndDiscardModal state={state} onConfirm={onSubmitDiscard} />
      )}
    </div>
  );
};
