import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  Minus,
  Plus,
  Shield,
  ShieldOff,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  ALL_RESOURCES,
  CATEGORY_META,
  getCard,
  RESOURCE_META,
} from '../engine/cards';
import {
  EffectiveCostResult,
  GreenCardInstance,
  ResourceKey,
} from '../engine/types';

export interface GameCardProps {
  cardId: number;
  face: 'front' | 'back';
  /** Trigger 3D flip celebration animation from front to back */
  isFlippingToSolved?: boolean;
  /** Red card state */
  effectiveCost?: EffectiveCostResult;
  solveApCost?: number;
  canSolve?: boolean;
  solveDisabledReason?: string;
  onSolve?: () => void;
  canSwap?: boolean;
  swapDisabledReason?: string;
  onSwap?: () => void;
  isIgnoredDebuff?: boolean;
  isShieldedDebuff?: boolean;
  canToggleIgnore?: boolean;
  ignoreDisabledReason?: string;
  onToggleIgnore?: () => void;
  /** Green card state */
  greenInstance?: GreenCardInstance;
  tapApCost?: number;
  canTap?: boolean;
  tapDisabledReason?: string;
  onTap?: () => void;
  /** Passive tucking */
  canTuck?: boolean;
  playerRes?: Record<ResourceKey, number>;
  onTuck?: (res: ResourceKey) => void;
  onUntuck?: (res: ResourceKey) => void;
  /** Market / Draft selection */
  selectable?: boolean;
  selectLabel?: string;
  onSelect?: () => void;
  /** Inspect / Zoom */
  onInspect?: (cardId: number, initialFace: 'front' | 'back') => void;
  compact?: boolean;
}

const FallbackCardFace: React.FC<{ cardId: number; side: 'front' | 'back' }> = ({
  cardId,
  side,
}) => {
  const card = getCard(cardId);
  const isFront = side === 'front';
  const catMeta = CATEGORY_META[card.category];

  return (
    <div
      className={`w-full h-full flex flex-col justify-between p-2.5 rounded-[10px] border-[3px] select-none ${
        isFront
          ? 'bg-gradient-to-b from-rose-50 via-white to-amber-50/70 border-problem'
          : 'bg-gradient-to-b from-emerald-50 via-white to-teal-50/70 border-solved'
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold tracking-tight text-amber-500">
            {'★'.repeat(card.star)}
          </span>
          <span
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${catMeta.badgeClass}`}
          >
            {catMeta.icon} {card.category}
          </span>
        </div>
        <h4 className="font-display font-bold text-xs leading-tight text-slate-900 line-clamp-2">
          {isFront ? card.frontName : card.backName}
        </h4>
      </div>

      <div className="my-auto py-1 text-center">
        <div
          className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center text-2xl shadow-inner ${
            isFront ? 'bg-rose-100/80' : 'bg-emerald-100/80'
          }`}
        >
          {isFront ? '😢' : '😊'}
        </div>
      </div>

      <div
        className={`rounded-lg p-1.5 text-[10px] leading-snug border ${
          isFront
            ? 'bg-rose-50/90 border-rose-200 text-rose-900'
            : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
        }`}
      >
        <p className="font-semibold line-clamp-3">
          {isFront ? card.debuffDesc : card.backDesc}
        </p>
        <div className="mt-1 flex items-center justify-between text-[9px] text-slate-500 font-medium">
          <span>ID #{card.id}</span>
          <span>
            {card.vp} VP • {card.skillPt} PT
          </span>
        </div>
      </div>
    </div>
  );
};

export const GameCard: React.FC<GameCardProps> = ({
  cardId,
  face,
  isFlippingToSolved = false,
  effectiveCost,
  solveApCost,
  canSolve,
  solveDisabledReason,
  onSolve,
  canSwap,
  swapDisabledReason,
  onSwap,
  isIgnoredDebuff,
  isShieldedDebuff,
  canToggleIgnore,
  ignoreDisabledReason,
  onToggleIgnore,
  greenInstance,
  tapApCost,
  canTap,
  tapDisabledReason,
  onTap,
  canTuck,
  playerRes,
  onTuck,
  onUntuck,
  selectable,
  selectLabel,
  onSelect,
  onInspect,
  compact = false,
}) => {
  const card = getCard(cardId);
  const [frontErr, setFrontErr] = useState(false);
  const [backErr, setBackErr] = useState(false);

  const isTapped = face === 'back' && Boolean(greenInstance?.tapped);
  const showBack = face === 'back' || isFlippingToSolved;

  const isFueled = (() => {
    if (!card.tuckReq || !greenInstance) return false;
    return (Object.entries(card.tuckReq) as [ResourceKey, number][]).every(
      ([r, req]) => (greenInstance.tucked[r] ?? 0) >= req
    );
  })();

  const handleContextMenu = (e: React.MouseEvent) => {
    if (onInspect) {
      e.preventDefault();
      onInspect(cardId, face);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94, y: 10 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
        rotate: isTapped ? -2.2 : 0,
      }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.25 }}
      onContextMenu={handleContextMenu}
      className={`group relative flex flex-col ${
        compact ? 'w-[148px] sm:w-[162px]' : 'w-[172px] sm:w-[196px]'
      } shrink-0`}
    >
      {/* 3D Card Artwork Container (63:88 ratio) */}
      <div
        className={`relative w-full aspect-[63/88] perspective-1000 rounded-xl transition-shadow duration-300 ${
          isFlippingToSolved
            ? 'ring-4 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.75)]'
            : selectable
              ? 'ring-2 ring-sky-400 hover:ring-4 hover:ring-sky-500 shadow-card hover:shadow-card-hover cursor-pointer'
              : face === 'front'
                ? 'shadow-card hover:shadow-card-hover'
                : isFueled
                  ? 'ring-2 ring-emerald-400 shadow-card'
                  : 'shadow-card hover:shadow-card-hover'
        }`}
        onClick={() => {
          if (selectable && onSelect) onSelect();
        }}
      >
        <motion.div
          className="relative w-full h-full preserve-3d"
          initial={false}
          animate={{ rotateY: showBack ? 180 : 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* FRONT (RED) */}
          <div className="absolute inset-0 backface-hidden rounded-xl overflow-hidden bg-white">
            {!frontErr ? (
              <img
                src={card.frontImage}
                alt={`${card.frontName} (Front)`}
                onError={() => setFrontErr(true)}
                className="w-full h-full object-cover select-none pointer-events-none"
                loading="lazy"
              />
            ) : (
              <FallbackCardFace cardId={cardId} side="front" />
            )}
          </div>

          {/* BACK (GREEN) */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl overflow-hidden bg-white">
            {!backErr ? (
              <img
                src={card.backImage}
                alt={`${card.backName} (Back)`}
                onError={() => setBackErr(true)}
                className={`w-full h-full object-cover select-none pointer-events-none transition-all ${
                  isTapped ? 'brightness-[0.65] saturate-[0.65]' : ''
                }`}
                loading="lazy"
              />
            ) : (
              <FallbackCardFace cardId={cardId} side="back" />
            )}

            {/* Tapped Stamp Overlay */}
            {isTapped && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/20 pointer-events-none">
                <span className="px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-bold tracking-wide shadow-lg border border-white/25 -rotate-6">
                  ใช้งานแล้ว
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Floating Controls below card title banner so title text is never obscured */}
        <div className="absolute top-9 right-1.5 z-10 flex items-center gap-1">
          {face === 'front' && (isIgnoredDebuff || isShieldedDebuff) && (
            <span
              title={
                isShieldedDebuff
                  ? 'ป้องกันดีบัฟเทิร์นนี้ (ID 20)'
                  : 'เพิกเฉยดีบัฟ (สายสุขภาพ)'
              }
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-600/95 text-white text-[10px] font-bold shadow"
            >
              <Shield className="w-3 h-3" />
              {isShieldedDebuff ? 'ID20' : 'เพิกเฉย'}
            </span>
          )}

          {face === 'back' && card.tuckReq && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shadow ${
                isFueled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500/95 text-white'
              }`}
            >
              {isFueled ? '⚡ Active' : 'รอวางโทเคน'}
            </span>
          )}

          {onInspect && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect(cardId, face);
              }}
              title="ดูรายละเอียดการ์ด (คลิกขวาได้)"
              className="p-1.5 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white shadow backdrop-blur-sm transition-transform hover:scale-110"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Celebratory Sparkle on Flip */}
        {isFlippingToSolved && (
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1.1 }}
            className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
          >
            <div className="px-3 py-1.5 rounded-full bg-emerald-600/95 text-white font-display font-bold text-xs shadow-xl flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-300" />
              แก้ไขสำเร็จ! +{card.vp} VP
            </div>
          </motion.div>
        )}
      </div>

      {/* COMPACT FOOTER HUD (Never obscures card artwork) */}
      <div className="mt-1.5 space-y-1">
        {/* Selectable button (Market / Snake Draft / Refill) */}
        {selectable && onSelect && (
          <button
            type="button"
            onClick={onSelect}
            className="w-full py-1.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-700 active:scale-[0.98] text-white font-display font-semibold text-xs shadow-sm transition flex items-center justify-center gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {selectLabel ?? 'เลือกการ์ดใบนี้'}
          </button>
        )}

        {/* RED CARD ACTION HUD */}
        {face === 'front' && effectiveCost && (
          <div className="rounded-xl bg-white/95 border border-rose-200/90 p-1.5 shadow-sm space-y-1.5">
            {/* Live Effective Cost Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {ALL_RESOURCES.filter((r) => effectiveCost.total[r] > 0).map(
                (r) => {
                  const baseVal = effectiveCost.base[r] ?? 0;
                  const totalVal = effectiveCost.total[r];
                  const isSurcharged = totalVal > baseVal;
                  const meta = RESOURCE_META[r];
                  return (
                    <span
                      key={r}
                      title={
                        isSurcharged
                          ? `${meta.thName}: พื้นฐาน ${baseVal} + เพิ่มจากดีบัฟ/ขาดสกิล ${totalVal - baseVal}`
                          : `${meta.thName}: ${totalVal}`
                      }
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-bold border ${
                        isSurcharged
                          ? 'bg-rose-100 text-rose-800 border-rose-400 ring-1 ring-rose-300'
                          : `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                      }`}
                    >
                      <span>{meta.icon}</span>
                      <span>{totalVal}</span>
                      {isSurcharged && (
                        <span className="text-[9px] text-rose-600">
                          (+{totalVal - baseVal})
                        </span>
                      )}
                    </span>
                  );
                }
              )}
            </div>

            {/* Solve + Swap (3 AP) + Health Ignore buttons */}
            <div className="flex items-center gap-1">
              {onSolve && (
                <button
                  type="button"
                  disabled={!canSolve}
                  onClick={onSolve}
                  title={
                    canSolve
                      ? `แก้ปัญหาใบนี้ (ใช้ ${solveApCost ?? 2} AP)`
                      : solveDisabledReason
                  }
                  className={`flex-1 py-1.5 px-2 rounded-lg font-display font-bold text-[11px] transition flex items-center justify-center gap-1 ${
                    canSolve
                      ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                  }`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  แก้ ({solveApCost ?? 2} AP)
                </button>
              )}

              {onSwap && (
                <button
                  type="button"
                  disabled={!canSwap}
                  onClick={onSwap}
                  title={
                    canSwap
                      ? 'สับเปลี่ยนการ์ดปัญหานี้กับตลาดกลาง (ใช้ 3 AP)'
                      : swapDisabledReason
                  }
                  className={`py-1.5 px-2 rounded-lg font-display font-bold text-[11px] border transition flex items-center justify-center gap-0.5 shrink-0 ${
                    canSwap
                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 shadow-sm active:scale-95'
                      : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  3 AP
                </button>
              )}

              {onToggleIgnore && (
                <button
                  type="button"
                  disabled={!canToggleIgnore}
                  onClick={onToggleIgnore}
                  title={
                    canToggleIgnore
                      ? isIgnoredDebuff
                        ? 'ยกเลิกเพิกเฉยดีบัฟ'
                        : 'เพิกเฉยดีบัฟใบนี้ (0 AP)'
                      : ignoreDisabledReason
                  }
                  className={`p-1.5 rounded-lg border text-xs transition ${
                    isIgnoredDebuff
                      ? 'bg-sky-600 text-white border-sky-700 hover:bg-sky-700'
                      : canToggleIgnore
                        ? 'bg-sky-50 text-sky-700 border-sky-300 hover:bg-sky-100'
                        : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  {isIgnoredDebuff ? (
                    <ShieldOff className="w-3.5 h-3.5" />
                  ) : (
                    <Shield className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* GREEN CARD ACTION HUD */}
        {face === 'back' && greenInstance && (
          <div className="rounded-xl bg-white/95 border border-emerald-200/90 p-1.5 shadow-sm space-y-1.5">
            {/* Active Skill Tap Button */}
            {card.skillType !== 'passive' && onTap && (
              <button
                type="button"
                disabled={!canTap}
                onClick={onTap}
                title={
                  canTap
                    ? `สั่งใช้งาน ${card.backName} (${tapApCost === 0 ? 'ฟรี 0 AP!' : `${tapApCost} AP`})`
                    : tapDisabledReason
                }
                className={`w-full py-1.5 px-2 rounded-lg font-display font-bold text-xs transition flex items-center justify-center gap-1 ${
                  canTap
                    ? 'bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {isTapped
                  ? 'ใช้งานแล้ว'
                  : tapApCost === 0
                    ? 'ใช้งานฟรี! (0 AP)'
                    : `ใช้งาน (${tapApCost ?? 1} AP)`}
              </button>
            )}

            {/* Passive Label (non-tuck passive like ID 8, 11, 26, 27) */}
            {card.skillType === 'passive' && !card.tuckReq && (
              <div className="text-center py-0.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 rounded-md border border-emerald-200/70">
                ☀️ Passive อัตโนมัติ
              </div>
            )}

            {/* Passive Tucking Slots UI (ID 17, 28, 29, 30, 32) */}
            {card.tuckReq && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 px-0.5">
                  <span>วางใต้การ์ด (0 AP)</span>
                  {card.id === 17 && (
                    <span className="text-indigo-600">ใช้ 👤x2</span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  {(Object.entries(card.tuckReq) as [ResourceKey, number][]).map(
                    ([res, req]) => {
                      const cur = greenInstance.tucked[res] ?? 0;
                      const meta = RESOURCE_META[res];
                      const hasInHand = (playerRes?.[res] ?? 0) > 0;
                      return (
                        <div
                          key={res}
                          className="flex items-center justify-between gap-1 bg-slate-50 rounded-lg px-1.5 py-0.5 border border-slate-200"
                        >
                          <span className="text-[11px] font-bold flex items-center gap-1">
                            <span>{meta.icon}</span>
                            <span
                              className={
                                cur >= req
                                  ? 'text-emerald-700'
                                  : 'text-slate-700'
                              }
                            >
                              {cur}/{req}
                            </span>
                          </span>
                          {canTuck && onTuck && onUntuck && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={cur <= 0}
                                onClick={() => onUntuck(res)}
                                title={`ดึง ${meta.thName} กลับเข้ามือ`}
                                className="p-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={cur >= req || !hasInHand}
                                onClick={() => onTuck(res)}
                                title={`วาง ${meta.thName} ไว้ใต้การ์ด`}
                                className="p-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-35"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};
