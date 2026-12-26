import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCw, Shield, X, AlertTriangle, Sparkles } from 'lucide-react';
import {
  ALL_RESOURCES,
  CATEGORY_META,
  getCard,
  RESOURCE_META,
} from '../engine/cards';
import { EffectiveCostResult, PlayerState, ResourceKey } from '../engine/types';
import { getEffectiveSolveCost, hasActiveDebuff } from '../engine/rules';

interface CardInspectorModalProps {
  cardId: number | null;
  initialFace?: 'front' | 'back';
  player?: PlayerState;
  onClose: () => void;
}

export const CardInspectorModal: React.FC<CardInspectorModalProps> = ({
  cardId,
  initialFace = 'front',
  player,
  onClose,
}) => {
  const [face, setFace] = useState<'front' | 'back'>(initialFace);
  const [imgErr, setImgErr] = useState<{ front?: boolean; back?: boolean }>({});

  React.useEffect(() => {
    setFace(initialFace);
    setImgErr({});
  }, [cardId, initialFace]);

  if (!cardId) return null;
  const card = getCard(cardId);
  const catMeta = CATEGORY_META[card.category];

  const effCost: EffectiveCostResult | null = player
    ? getEffectiveSolveCost(player, cardId)
    : null;

  const isInRed = player?.redCards.includes(cardId) ?? false;
  const debuffActive = player ? hasActiveDebuff(player, cardId) : false;
  const isIgnored = player?.ignoredDebuffs.includes(cardId) ?? false;
  const isShielded = player?.activeShielded.includes(cardId) ?? false;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="grid grid-cols-1 md:grid-cols-[270px_1fr] gap-6 items-start">
            {/* Left: Interactive 3D Flippable High-Res Card Art */}
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-[240px] sm:w-[260px] aspect-[63/88] perspective-1000 cursor-pointer"
                onClick={() => setFace((f) => (f === 'front' ? 'back' : 'front'))}
              >
                <motion.div
                  className="relative w-full h-full preserve-3d rounded-2xl shadow-xl"
                  animate={{ rotateY: face === 'back' ? 180 : 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="absolute inset-0 backface-hidden rounded-2xl overflow-hidden border-2 border-rose-300 bg-rose-50">
                    {!imgErr.front ? (
                      <img
                        src={card.frontImage}
                        alt={card.frontName}
                        onError={() =>
                          setImgErr((p) => ({ ...p, front: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-4 text-center text-rose-800 font-bold">
                        #{card.id} {card.frontName}
                      </div>
                    )}
                  </div>
                  <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl overflow-hidden border-2 border-emerald-300 bg-emerald-50">
                    {!imgErr.back ? (
                      <img
                        src={card.backImage}
                        alt={card.backName}
                        onError={() => setImgErr((p) => ({ ...p, back: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-4 text-center text-emerald-800 font-bold">
                        #{card.id} {card.backName}
                      </div>
                    )}
                  </div>
                </motion.div>
              </div>

              <button
                type="button"
                onClick={() => setFace((f) => (f === 'front' ? 'back' : 'front'))}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow transition"
              >
                <RotateCw className="w-4 h-4" />
                พลิกดูด้าน{face === 'front' ? 'หลังสีเขียว (แก้แล้ว)' : 'หน้าสีแดง (ปัญหา)'}
              </button>
            </div>

            {/* Right: Detailed Specs & Live Calculated Cost Breakdown */}
            <div className="space-y-4 pr-2">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-xs font-bold">
                    ID #{card.id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                    {'★'.repeat(card.star)} ({card.vp} VP • {card.skillPt} PT)
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${catMeta.badgeClass}`}
                  >
                    {catMeta.icon} {card.category}
                  </span>
                </div>

                <h3 className="font-display text-xl font-bold text-slate-900">
                  {face === 'front' ? card.frontName : card.backName}
                </h3>
                <p className="text-xs text-slate-500">
                  หน้าแดง: {card.frontName} ↔ หลังเขียว: {card.backName}
                </p>
              </div>

              {/* Front Problem / Debuff Box */}
              <div className="rounded-2xl bg-rose-50/90 border border-rose-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    ดีบัฟหน้าแดง (Problem)
                  </span>
                  {isInRed && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        debuffActive
                          ? 'bg-rose-600 text-white'
                          : 'bg-sky-600 text-white'
                      }`}
                    >
                      {debuffActive
                        ? 'กำลังแสดงผล'
                        : isShielded
                          ? '🛡️ กันดีบัฟ (ID 20)'
                          : isIgnored
                            ? '🩺 เพิกเฉย (สุขภาพ)'
                            : 'ไม่แสดงผล'}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-rose-950">
                  {card.debuffDesc}
                </p>
                {card.noSkillDesc && (
                  <p className="text-xs text-amber-800 bg-amber-100/80 rounded-lg px-2.5 py-1.5 border border-amber-200">
                    <strong>เงื่อนไขสกิล:</strong> {card.noSkillDesc}
                  </p>
                )}
              </div>

              {/* Back Solved Ability Box */}
              <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    ความสามารถหลังเขียว (Solved)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold uppercase">
                    {card.skillType}
                  </span>
                </div>
                <p className="text-sm font-semibold text-emerald-950">
                  {card.backDesc}
                </p>
                {card.id === 17 && (
                  <p className="text-[11px] text-indigo-700 bg-indigo-50 rounded-lg px-2.5 py-1 border border-indigo-200">
                    หมายเหตุกติกา v1.0: การ์ด ID 17 Back ใช้โทเคน 👤 x2 วางใต้การ์ดเพื่อรับ +1 AP ถาวร
                  </p>
                )}
              </div>

              {/* Cost Breakdown */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  {effCost
                    ? 'ต้นทุนสุทธิที่คำนวณได้ตอนนี้ (Effective Cost)'
                    : 'ต้นทุนพื้นฐานในการแก้ไข (Base Cost)'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_RESOURCES.filter((r) =>
                    effCost ? effCost.total[r] > 0 : (card.cost[r] ?? 0) > 0
                  ).map((r) => {
                    const base = card.cost[r] ?? 0;
                    const tot = effCost ? effCost.total[r] : base;
                    const meta = RESOURCE_META[r];
                    const extra = tot - base;
                    return (
                      <span
                        key={r}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                          extra > 0
                            ? 'bg-rose-100 text-rose-900 border-rose-300'
                            : `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                        }`}
                      >
                        {meta.icon} {meta.thName} x{tot}
                        {extra > 0 && (
                          <span className="text-rose-600">(+{extra})</span>
                        )}
                      </span>
                    );
                  })}
                </div>

                {effCost && effCost.surcharges.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <div className="text-[11px] font-bold text-rose-700">
                      รายการบวกเพิ่มจากดีบัฟ / ขาดสกิล:
                    </div>
                    {effCost.surcharges.map((s, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-rose-100"
                      >
                        <span>{s.source}</span>
                        <span className="font-bold text-rose-700">
                          {(Object.entries(s.additions) as [ResourceKey, number][])
                            .map(([r, q]) => `${RESOURCE_META[r].icon}+${q}`)
                            .join(' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {player &&
                  (player.skills.health >= 1 ||
                    player.skills.tech >= 1 ||
                    player.skills.economy >= 3) && (
                    <div className="pt-2 border-t border-slate-200 flex items-center gap-1.5 text-[11px] text-sky-700">
                      <Shield className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        ระบบจะคำนวณสิทธิ์สลับทรัพยากรอัตโนมัติ (สุขภาพ/เทคโนโลยี Lv.1 และ การค้า Lv.3 💰→2 ของทั่วไป)
                      </span>
                    </div>
                  )}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
