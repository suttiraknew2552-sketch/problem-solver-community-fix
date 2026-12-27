import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Minus, Plus, Shield, Sparkles, X, Cpu } from 'lucide-react';
import {
  ADVANCED_RESOURCES,
  BASIC_RESOURCES,
  getCard,
  RESOURCE_META,
} from '../engine/cards';
import {
  canObtainResource,
  canTapGreenCard,
  getCentralExchangeBasicCost,
  getEconLv2BasicCost,
  getRequiredEndDiscardCount,
  hasActiveDebuff,
} from '../engine/rules';
import {
  AdvancedResourceKey,
  BasicResourceKey,
  GameState,
  StarLevel,
  TapCardOptions,
} from '../engine/types';

// ==================== 1. EXCHANGE / ECON LV.2 MODAL ====================
export const ExchangeModal: React.FC<{
  mode: 'central' | 'econLv2';
  state: GameState;
  onConfirm: (
    payBasic: Partial<Record<BasicResourceKey, number>>,
    targetAdv: AdvancedResourceKey
  ) => void;
  onClose: () => void;
}> = ({ mode, state, onConfirm, onClose }) => {
  const player = state.players[state.currentPlayerIdx];
  const reqCount =
    mode === 'central'
      ? getCentralExchangeBasicCost(player)
      : getEconLv2BasicCost(player);

  const [pay, setPay] = useState<Record<BasicResourceKey, number>>({
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
  });
  const [target, setTarget] = useState<AdvancedResourceKey>(() => {
    const id12 = hasActiveDebuff(player, 12);
    const valid = ADVANCED_RESOURCES.find(
      (r) =>
        canObtainResource(state, state.currentPlayerIdx, r) &&
        !(r === 'money' && id12)
    );
    return valid ?? 'oil';
  });

  const selectedSum = BASIC_RESOURCES.reduce((s, r) => s + pay[r], 0);
  const id12Blocked = target === 'money' && hasActiveDebuff(player, 12);
  const canConfirm =
    selectedSum === reqCount &&
    canObtainResource(state, state.currentPlayerIdx, target) &&
    !id12Blocked;

  const adjust = (r: BasicResourceKey, delta: number) => {
    setPay((prev) => {
      const nextVal = prev[r] + delta;
      if (nextVal < 0 || nextVal > player.res[r]) return prev;
      if (delta > 0 && selectedSum >= reqCount) return prev;
      return { ...prev, [r]: nextVal };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {mode === 'central'
                ? '🔄 แลกทรัพยากรกองกลาง (1 AP)'
                : '🏦 นายทุนชุมชน — การค้า Lv.2 (0 AP ฟรี)'}
            </h3>
            <p className="text-xs text-slate-500">
              จ่ายของทั่วไปรวม <strong>{reqCount} ชิ้น</strong> → รับของขั้นสูง 1 ชิ้น
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Select Basics to Pay */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>เลือกของทั่วไปที่จะจ่าย:</span>
            <span
              className={
                selectedSum === reqCount ? 'text-emerald-600' : 'text-amber-600'
              }
            >
              {selectedSum} / {reqCount} ชิ้น
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {BASIC_RESOURCES.map((r) => {
              const meta = RESOURCE_META[r];
              return (
                <div
                  key={r}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <div className="text-sm font-bold">
                      {meta.icon} {meta.thName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      มีอยู่ {player.res[r]}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pay[r] <= 0}
                      onClick={() => adjust(r, -1)}
                      className="p-1 rounded-lg bg-white border border-slate-300 disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-4 text-center font-bold text-sm">
                      {pay[r]}
                    </span>
                    <button
                      type="button"
                      disabled={
                        pay[r] >= player.res[r] || selectedSum >= reqCount
                      }
                      onClick={() => adjust(r, 1)}
                      className="p-1 rounded-lg bg-slate-900 text-white disabled:opacity-35"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Select Target Advanced Resource */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">
            เลือกทรัพยากรขั้นสูงที่จะรับ:
          </div>
          <div className="grid grid-cols-3 gap-2">
            {ADVANCED_RESOURCES.map((r) => {
              const meta = RESOURCE_META[r];
              const obtainable = canObtainResource(
                state,
                state.currentPlayerIdx,
                r
              );
              const blocked =
                !obtainable || (r === 'money' && hasActiveDebuff(player, 12));
              return (
                <button
                  key={r}
                  type="button"
                  disabled={blocked}
                  onClick={() => setTarget(r)}
                  className={`p-2.5 rounded-xl border-2 text-center transition ${
                    target === r && !blocked
                      ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                      : blocked
                        ? 'border-slate-200 bg-slate-100 opacity-45 cursor-not-allowed'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-xl">{meta.icon}</div>
                  <div className="text-xs font-bold text-slate-900">
                    {meta.thName}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {state.supply[r] > 0
                      ? `กองกลาง ${state.supply[r]}`
                      : obtainable
                        ? '🧲 ดึงจากเพื่อน'
                        : 'หมด (0)'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(pay, target)}
          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-display font-bold text-sm shadow transition"
        >
          ยืนยันการแลกเปลี่ยน
        </button>
      </motion.div>
    </div>
  );
};

// ==================== 2. ECON LV.1 SWAP MODAL ====================
export const EconLv1Modal: React.FC<{
  state: GameState;
  onConfirm: (give: BasicResourceKey, get: BasicResourceKey) => void;
  onClose: () => void;
}> = ({ state, onConfirm, onClose }) => {
  const player = state.players[state.currentPlayerIdx];
  const [give, setGive] = useState<BasicResourceKey>(
    () => BASIC_RESOURCES.find((r) => player.res[r] > 0) ?? 'water'
  );
  const [get, setGet] = useState<BasicResourceKey>(
    () =>
      BASIC_RESOURCES.find((r) => r !== give && state.supply[r] > 0) ??
      'electric'
  );

  const id23Blocked = (r: BasicResourceKey) => {
    if (!hasActiveDebuff(player, 23)) return false;
    if (r === 'water' && state.turn.receivedResTypes.includes('human'))
      return true;
    if (r === 'human' && state.turn.receivedResTypes.includes('water'))
      return true;
    return false;
  };

  const valid =
    give !== get &&
    player.res[give] > 0 &&
    canObtainResource(state, state.currentPlayerIdx, get) &&
    !id23Blocked(get);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              💱 ตลาดเสรี — การค้า Lv.1 (0 AP ฟรี)
            </h3>
            <p className="text-xs text-slate-500">
              เปลี่ยนทรัพยากรทั่วไป 1 ชิ้นเป็นชนิดอื่น 1 ชิ้น (1 ครั้ง/เทิร์น)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">จ่ายออก 1 ชิ้น:</div>
          <div className="grid grid-cols-4 gap-2">
            {BASIC_RESOURCES.map((r) => {
              const meta = RESOURCE_META[r];
              return (
                <button
                  key={r}
                  type="button"
                  disabled={player.res[r] <= 0}
                  onClick={() => setGive(r)}
                  className={`p-2 rounded-xl border-2 text-center transition ${
                    give === r
                      ? 'border-rose-500 bg-rose-50'
                      : 'border-slate-200 disabled:opacity-35'
                  }`}
                >
                  <div className="text-lg">{meta.icon}</div>
                  <div className="text-[11px] font-bold">มี {player.res[r]}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">รับเข้า 1 ชิ้น:</div>
          <div className="grid grid-cols-4 gap-2">
            {BASIC_RESOURCES.map((r) => {
              const meta = RESOURCE_META[r];
              const blocked =
                r === give ||
                !canObtainResource(state, state.currentPlayerIdx, r) ||
                id23Blocked(r);
              return (
                <button
                  key={r}
                  type="button"
                  disabled={blocked}
                  onClick={() => setGet(r)}
                  className={`p-2 rounded-xl border-2 text-center transition ${
                    get === r && !blocked
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-slate-200 disabled:opacity-35'
                  }`}
                >
                  <div className="text-lg">{meta.icon}</div>
                  <div className="text-[11px] font-bold">
                    คลัง {state.supply[r]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={!valid}
          onClick={() => onConfirm(give, get)}
          className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-display font-bold text-sm shadow transition"
        >
          ยืนยันการสลับฟรี (0 AP)
        </button>
      </motion.div>
    </div>
  );
};

// ==================== 3. GREEN CARD CHOICE MODAL (ID 10, 12, 19, 20, 23, 24, 31) ====================
export const TapChoiceModal: React.FC<{
  cardId: number;
  state: GameState;
  onConfirm: (options: TapCardOptions) => void;
  onClose: () => void;
}> = ({ cardId, state, onConfirm, onClose }) => {
  const player = state.players[state.currentPlayerIdx];
  const card = getCard(cardId);

  // Flexible pay (ID 12)
  const [payBasic, setPayBasic] = useState<Record<BasicResourceKey, number>>({
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
  });

  // Flexible pick (ID 10, 19, 23, 24)
  const [pickRes, setPickRes] = useState<Record<BasicResourceKey, number>>({
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
  });

  // Shield card (ID 20)
  const [shieldCardId, setShieldCardId] = useState<number>(
    player.redCards[0] ?? 0
  );

  // Smart City AI (ID 31)
  const [selectedAiCards, setSelectedAiCards] = useState<number[]>([]);

  const paySum = BASIC_RESOURCES.reduce((s, r) => s + payBasic[r], 0);
  const pickSum = BASIC_RESOURCES.reduce((s, r) => s + pickRes[r], 0);
  const reqPay = card.tapExtraCost?.anyBasicCount ?? 0;
  const reqPick = card.tapChoice?.count ?? 0;

  const eligibleAiCards = useMemo(() => {
    if (!card.isSmartCityAi) return [];
    return player.greenCards.filter((g) => {
      if (g.id === 31 || g.tapped) return false;
      const c = getCard(g.id);
      if (c.skillType === 'passive') return false;
      return canTapGreenCard(state, state.currentPlayerIdx, g.id, true).allowed;
    });
  }, [card.isSmartCityAi, player.greenCards, state]);

  const aiStarSum = selectedAiCards.reduce(
    (s, id) => s + getCard(id).star,
    0
  );

  const isPickBlocked = (r: BasicResourceKey): boolean => {
    if (card.tapChoice && !card.tapChoice.allowed.includes(r)) return true;
    if (state.supply[r] <= pickRes[r]) return true;
    if (r === 'water' && hasActiveDebuff(player, 7)) return true;
    if (r === 'electric' && hasActiveDebuff(player, 25)) return true;
    if (hasActiveDebuff(player, 23)) {
      const hasWater =
        state.turn.receivedResTypes.includes('water') || pickRes.water > 0;
      const hasHuman =
        state.turn.receivedResTypes.includes('human') || pickRes.human > 0;
      if (r === 'water' && hasHuman) return true;
      if (r === 'human' && hasWater) return true;
    }
    return false;
  };

  const canSubmit = (() => {
    if (reqPay > 0 && paySum !== reqPay) return false;
    if (reqPick > 0 && pickSum === 0) return false;
    if (card.isShieldAction && !player.redCards.includes(shieldCardId))
      return false;
    if (
      card.isSmartCityAi &&
      (selectedAiCards.length === 0 || aiStarSum > 3)
    )
      return false;
    return true;
  })();

  const handleConfirm = () => {
    if (card.isSmartCityAi) {
      // Auto-populate default sub-options for any triggered card that needs picks/pay
      const subOpts: Record<
        number,
        Omit<TapCardOptions, 'freeTriggerIds' | 'freeTriggerOptions'>
      > = {};
      for (const tid of selectedAiCards) {
        const subCard = getCard(tid);
        if (subCard.isShieldAction && player.redCards[0]) {
          subOpts[tid] = { shieldCardId: player.redCards[0] };
        } else if (subCard.tapChoice) {
          const allowed = subCard.tapChoice.allowed as BasicResourceKey[];
          const picks: Partial<Record<BasicResourceKey, number>> = {};
          let rem = subCard.tapChoice.count;
          for (const r of allowed) {
            if (rem <= 0) break;
            if (r === 'water' && hasActiveDebuff(player, 7)) continue;
            if (r === 'electric' && hasActiveDebuff(player, 25)) continue;
            const take = Math.min(rem, state.supply[r]);
            if (take > 0) {
              picks[r] = take;
              rem -= take;
            }
          }
          subOpts[tid] = { pickResources: picks };
        } else if (subCard.tapExtraCost?.anyBasicCount) {
          const p: Partial<Record<BasicResourceKey, number>> = {};
          let rem = subCard.tapExtraCost.anyBasicCount;
          for (const r of BASIC_RESOURCES) {
            const take = Math.min(rem, player.res[r]);
            if (take > 0) {
              p[r] = take;
              rem -= take;
            }
          }
          subOpts[tid] = { payBasic: p };
        }
      }
      onConfirm({
        freeTriggerIds: selectedAiCards,
        freeTriggerOptions: subOpts,
      });
      return;
    }

    onConfirm({
      payBasic: reqPay > 0 ? payBasic : undefined,
      pickResources: reqPick > 0 ? pickRes : undefined,
      shieldCardId: card.isShieldAction ? shieldCardId : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              ⚡ #{card.id} {card.backName}
            </h3>
            <p className="text-xs text-emerald-700 font-medium">
              {card.backDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pay Basic (ID 12) */}
        {reqPay > 0 && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>เลือกของทั่วไปที่ต้องการจ่าย:</span>
              <span
                className={
                  paySum === reqPay ? 'text-emerald-600' : 'text-amber-600'
                }
              >
                {paySum}/{reqPay}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {BASIC_RESOURCES.map((r) => {
                const meta = RESOURCE_META[r];
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <span className="text-xs font-bold">
                      {meta.icon} ({player.res[r]})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={payBasic[r] <= 0}
                        onClick={() =>
                          setPayBasic((p) => ({ ...p, [r]: p[r] - 1 }))
                        }
                        className="p-1 rounded bg-white border disabled:opacity-35"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-4 text-center font-bold text-sm">
                        {payBasic[r]}
                      </span>
                      <button
                        type="button"
                        disabled={
                          payBasic[r] >= player.res[r] || paySum >= reqPay
                        }
                        onClick={() =>
                          setPayBasic((p) => ({ ...p, [r]: p[r] + 1 }))
                        }
                        className="p-1 rounded bg-slate-900 text-white disabled:opacity-35"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pick Basic Resources (ID 10, 19, 23, 24) */}
        {reqPick > 0 && card.tapChoice && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>เลือกทรัพยากรที่จะรับ (สูงสุด {reqPick} ชิ้น):</span>
              <span className="text-emerald-600">
                {pickSum}/{reqPick}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(card.tapChoice.allowed as BasicResourceKey[]).map((r) => {
                const meta = RESOURCE_META[r];
                const addDisabled = pickSum >= reqPick || isPickBlocked(r);
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-emerald-50/50 px-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-bold">
                        {meta.icon} {meta.thName}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        คลัง {state.supply[r]}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pickRes[r] <= 0}
                        onClick={() =>
                          setPickRes((p) => ({ ...p, [r]: p[r] - 1 }))
                        }
                        className="p-1 rounded bg-white border disabled:opacity-35"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-4 text-center font-bold text-sm">
                        {pickRes[r]}
                      </span>
                      <button
                        type="button"
                        disabled={addDisabled}
                        onClick={() =>
                          setPickRes((p) => ({ ...p, [r]: p[r] + 1 }))
                        }
                        className="p-1 rounded bg-emerald-600 text-white disabled:opacity-35"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Shield Red Card Target (ID 20) */}
        {card.isShieldAction && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-600" />
              เลือกการ์ดปัญหาสีแดง 1 ใบเพื่อป้องกันดีบัฟในเทิร์นถัดไป:
            </div>
            <div className="space-y-1.5">
              {player.redCards.map((rid) => {
                const rc = getCard(rid);
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => setShieldCardId(rid)}
                    className={`w-full text-left p-2.5 rounded-xl border-2 transition ${
                      shieldCardId === rid
                        ? 'border-sky-500 bg-sky-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">
                      {'★'.repeat(rc.star)} #{rid} {rc.frontName}
                    </div>
                    <div className="text-[11px] text-rose-700">
                      ดีบัฟ: {rc.debuffDesc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Smart City AI Multi-Trigger (ID 31) */}
        {card.isSmartCityAi && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1 text-sky-700">
                <Cpu className="w-4 h-4" /> เลือกการ์ด Active อื่น (ฟรี 0 AP):
              </span>
              <span
                className={
                  aiStarSum <= 3 ? 'text-emerald-600' : 'text-rose-600'
                }
              >
                ผลรวมดาว: {aiStarSum} / 3 ★
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {eligibleAiCards.map((g) => {
                const gc = getCard(g.id);
                const checked = selectedAiCards.includes(g.id);
                const tooHeavy = !checked && aiStarSum + gc.star > 3;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={tooHeavy}
                    onClick={() =>
                      setSelectedAiCards((prev) =>
                        checked
                          ? prev.filter((x) => x !== g.id)
                          : [...prev, g.id]
                      )
                    }
                    className={`w-full text-left p-2.5 rounded-xl border-2 flex items-center justify-between gap-2 transition ${
                      checked
                        ? 'border-emerald-500 bg-emerald-50'
                        : tooHeavy
                          ? 'border-slate-200 bg-slate-50 opacity-45 cursor-not-allowed'
                          : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {'★'.repeat(gc.star)} #{gc.id} {gc.backName}
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        {gc.backDesc}
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                        checked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleConfirm}
          className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-display font-bold text-sm shadow transition"
        >
          ยืนยันใช้งานการ์ด
        </button>
      </motion.div>
    </div>
  );
};

// ==================== 4. END-OF-TURN DISCARD MODAL (ID 15 / ID 27) ====================
export const EndDiscardModal: React.FC<{
  state: GameState;
  onConfirm: (discards: Partial<Record<BasicResourceKey, number>>) => void;
}> = ({ state, onConfirm }) => {
  const player = state.players[state.currentPlayerIdx];
  const req = getRequiredEndDiscardCount(player);
  const [discards, setDiscards] = useState<Record<BasicResourceKey, number>>({
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
  });

  const sum = BASIC_RESOURCES.reduce((s, r) => s + discards[r], 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border-2 border-rose-300 p-5 space-y-4"
      >
        <div>
          <h3 className="font-display text-lg font-bold text-rose-700">
            ⚠️ ดีบัฟจบเทิร์น — ทิ้งทรัพยากรทั่วไป
          </h3>
          <p className="text-xs text-slate-600">
            {player.name} ต้องเลือกทิ้งทรัพยากรทั่วไปคืนกองกลาง{' '}
            <strong>{req} ชิ้น</strong> (จากดีบัฟ ID 15 / ID 27)
          </p>
        </div>

        <div className="flex justify-between text-xs font-bold">
          <span>เลือกทรัพยากรที่จะทิ้ง:</span>
          <span className={sum === req ? 'text-emerald-600' : 'text-rose-600'}>
            {sum} / {req} ชิ้น
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {BASIC_RESOURCES.map((r) => {
            const meta = RESOURCE_META[r];
            return (
              <div
                key={r}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-rose-50/40 px-3 py-2"
              >
                <div>
                  <div className="text-xs font-bold">
                    {meta.icon} {meta.thName}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    มี {player.res[r]}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={discards[r] <= 0}
                    onClick={() =>
                      setDiscards((d) => ({ ...d, [r]: d[r] - 1 }))
                    }
                    className="p-1 rounded bg-white border disabled:opacity-35"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-4 text-center font-bold text-sm">
                    {discards[r]}
                  </span>
                  <button
                    type="button"
                    disabled={discards[r] >= player.res[r] || sum >= req}
                    onClick={() =>
                      setDiscards((d) => ({ ...d, [r]: d[r] + 1 }))
                    }
                    className="p-1 rounded bg-rose-600 text-white disabled:opacity-35"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={sum !== req}
          onClick={() => onConfirm(discards)}
          className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-display font-bold text-sm shadow transition"
        >
          ยืนยันทิ้งทรัพยากร ({sum}/{req})
        </button>
      </motion.div>
    </div>
  );
};

// ==================== 5. HEALTH LV.3 SOLVE REFUND MODAL ====================
export const HealthRefundModal: React.FC<{
  cardId: number;
  state: GameState;
  onConfirm: (refund: 'water' | 'human') => void;
  onClose: () => void;
}> = ({ cardId, state, onConfirm, onClose }) => {
  const card = getCard(cardId);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-emerald-200 p-5 space-y-4 text-center"
      >
        <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <Sparkles className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            🩺 เมืองสุขภาวะยั่งยืน (สุขภาพ Lv.3)
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            เมื่อแก้ปัญหา <strong>#{card.id} {card.frontName}</strong> สำเร็จ
            คุณจะเลือกรับทรัพยากรใดคืน 1 ชิ้น?
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onConfirm('water')}
            className="p-3 rounded-2xl border-2 border-sky-300 bg-sky-50 hover:bg-sky-100 transition font-display font-bold text-sky-900"
          >
            <div className="text-2xl mb-1">💧</div>
            น้ำ (คลัง {state.supply.water})
          </button>
          <button
            type="button"
            onClick={() => onConfirm('human')}
            className="p-3 rounded-2xl border-2 border-indigo-300 bg-indigo-50 hover:bg-indigo-100 transition font-display font-bold text-indigo-900"
          >
            <div className="text-2xl mb-1">👤</div>
            แรงงาน (คลัง {state.supply.human})
          </button>
        </div>
      </motion.div>
    </div>
  );
};

// ==================== 6. ANTI-SOFT-LOCK SWAP PROBLEM MODAL (3 AP) ====================
export const SwapProblemModal: React.FC<{
  redCardId: number;
  state: GameState;
  onConfirm: (marketStar: StarLevel, marketCardId: number) => void;
  onClose: () => void;
}> = ({ redCardId, state, onConfirm, onClose }) => {
  const oldCard = getCard(redCardId);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border-2 border-amber-300 p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              🔀 สับเปลี่ยนการ์ดปัญหากับตลาดกลาง (3 AP)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              นำการ์ด{' '}
              <strong className="text-rose-700">
                #{oldCard.id} {oldCard.frontName}
              </strong>{' '}
              ไปแลกกับการ์ดปัญหาใบใดก็ได้ในตลาดกลางด้านล่าง:
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {([1, 2, 3] as StarLevel[]).map((star) => {
            const list = state.market[star];
            if (list.length === 0) return null;
            return (
              <div key={star} className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700">
                  {'★'.repeat(star)} ตลาดระดับ {star} ดาว
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {list.map((cid) => {
                    const c = getCard(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onConfirm(star, cid)}
                        className="text-left p-3 rounded-2xl border-2 border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 transition space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-xs text-slate-900">
                            #{c.id} {c.frontName}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 shrink-0">
                            {c.vp} VP
                          </span>
                        </div>
                        <div className="text-[11px] text-rose-700">
                          ดีบัฟ: {c.debuffDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};
