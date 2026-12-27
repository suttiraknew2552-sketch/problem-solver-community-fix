import {
  ADVANCED_RESOURCES,
  ALL_RESOURCES,
  BASIC_RESOURCES,
  CARDS_DATA,
  getCard,
  INITIAL_SUPPLY,
  MAX_HAND_SIZE,
  RESOURCE_META,
  SKILL_UPGRADE_COSTS,
} from './cards';
import { isCardFueled } from './scoring';
import {
  ActionCheckResult,
  AdvancedResourceKey,
  BasicResourceKey,
  CostBreakdownItem,
  EffectiveCostResult,
  GameState,
  PlayerConfig,
  PlayerState,
  ResourceBag,
  ResourceKey,
  SkillKey,
  SolvePaymentPlan,
  StarLevel,
  TapCardOptions,
  TurnState,
} from './types';

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function emptyRes(): Record<ResourceKey, number> {
  return {
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
    oil: 0,
    tech: 0,
    money: 0,
  };
}

function createInitialTurnState(): TurnState {
  return {
    ap: 0,
    maxAp: 3,
    farmedTypes: [],
    receivedResTypes: [],
    farmCount: 0,
    greenTapCount: 0,
    usedEconLv1: false,
    usedEconLv2: false,
    usedTechLv2: false,
    usedTechLv3: false,
    gainedId17ApThisTurn: false,
    endPhaseStep: null,
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getTargetVp(playerCount: number): 16 | 14 | 12 {
  if (playerCount <= 2) return 16;
  if (playerCount === 3) return 14;
  return 12;
}

export function buildSnakeDraftOrder(playerCount: number): number[] {
  const forward = Array.from({ length: playerCount }, (_, i) => i);
  const backward = [...forward].reverse();
  return [...forward, ...backward, ...forward];
}

export function createGameState(
  configs: PlayerConfig[],
  options?: {
    mode?: 'local' | 'online';
    roomCode?: string;
    rng?: () => number;
  }
): GameState {
  const rng = options?.rng ?? Math.random;
  if (configs.length < 1 || configs.length > 4) {
    throw new Error('Player count must be between 1 and 4');
  }

  const players: PlayerState[] = configs.map((cfg, idx) => ({
    id: cfg.id ?? `p${idx + 1}`,
    name: cfg.name.trim() || `ผู้เล่น ${idx + 1}`,
    colorIdx: cfg.colorIdx ?? idx,
    isBot: cfg.isBot,
    vp: 0,
    skillPt: 0,
    res: emptyRes(),
    skills: { economy: 0, health: 0, tech: 0, community: 0 },
    redCards: [],
    greenCards: [],
    ignoredDebuffs: [],
    nextTurnShielded: [],
    activeShielded: [],
    setupResPicked: 0,
    setupResTypes: [],
  }));

  const deck1 = shuffle(
    CARDS_DATA.filter((c) => c.star === 1).map((c) => c.id),
    rng
  );
  const deck2 = shuffle(
    CARDS_DATA.filter((c) => c.star === 2).map((c) => c.id),
    rng
  );
  const deck3 = shuffle(
    CARDS_DATA.filter((c) => c.star === 3).map((c) => c.id),
    rng
  );

  // Patch v1.1 (Anti-Soft-Lock): Deal 3 one-star Problem Cards clockwise first (0 -> N-1 x 3 rounds)
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < players.length; i++) {
      const dealt = deck1.shift();
      if (dealt !== undefined) {
        players[i].redCards.push(dealt);
      }
    }
  }

  // Open remaining cards into central market (up to 4/3/2)
  const market1 = deck1.splice(0, 4);
  const market2 = deck2.splice(0, 3);
  const market3 = deck3.splice(0, 2);

  return {
    status: 'setup',
    mode: options?.mode ?? 'local',
    roomCode: options?.roomCode ?? '',
    hostId: players[0].id,
    players,
    targetVp: getTargetVp(players.length),
    setupStage: 'resources',
    draftOrder: buildSnakeDraftOrder(players.length),
    draftStep: 0,
    currentPlayerIdx: 0,
    turnNumber: 0,
    finalRoundTriggeredBy: null,
    supply: { ...INITIAL_SUPPLY },
    decks: { 1: deck1, 2: deck2, 3: deck3 },
    market: { 1: market1, 2: market2, 3: market3 },
    firstMover: { economy: null, health: null, tech: null, community: null },
    turn: createInitialTurnState(),
    logs: [
      `เริ่มเกมใหม่ (${players.length} ผู้เล่น) • เป้าหมาย ${getTargetVp(players.length)} PT`,
      `แจกการ์ดปัญหา ★ (1 ดาว) วนตามเข็มนาฬิกาคนละ 3 ใบเรียบร้อยแล้ว!`,
      `Setup: ดูการ์ดปัญหาของคุณ แล้วเลือกทรัพยากรทั่วไปตั้งต้นฟรี 2 ชิ้น (ไม่ซ้ำชนิด)`,
    ],
    solvedHistory: [],
  };
}

function addLog(state: GameState, message: string): void {
  state.logs.unshift(message);
  if (state.logs.length > 150) {
    state.logs.length = 150;
  }
}

export function hasSolved(player: PlayerState, cardId: number): boolean {
  return player.greenCards.some((g) => g.id === cardId);
}

/**
 * Section 4.1: Card debuff is active iff it is in redCards, NOT ignored (Health Lv.2-3),
 * and NOT shielded this turn (ID 20 from previous turn).
 */
export function hasActiveDebuff(player: PlayerState, cardId: number): boolean {
  return (
    player.redCards.includes(cardId) &&
    !player.ignoredDebuffs.includes(cardId) &&
    !player.activeShielded.includes(cardId)
  );
}

export function meetsCardSkillReqs(
  player: PlayerState,
  cardId: number
): boolean {
  const def = getCard(cardId);
  if (!def.skillReqs) return true;
  for (const [skill, reqLv] of Object.entries(def.skillReqs) as [
    SkillKey,
    number,
  ][]) {
    if (player.skills[skill] < reqLv) return false;
  }
  return true;
}

function addBagToRecord(
  target: Record<ResourceKey, number>,
  bag: ResourceBag
): void {
  for (const [k, v] of Object.entries(bag) as [ResourceKey, number][]) {
    if (v) target[k] += v;
  }
}

/**
 * Section 4.2: Effective Cost calculation (Base + Active Debuff Additions + Self No-Skill + Global No-Skill Auras)
 */
export function getEffectiveSolveCost(
  player: PlayerState,
  cardId: number
): EffectiveCostResult {
  const card = getCard(cardId);
  const total = emptyRes();
  addBagToRecord(total, card.cost);

  const surcharges: CostBreakdownItem[] = [];

  const pushSurcharge = (
    source: string,
    additions: ResourceBag,
    type: CostBreakdownItem['type'],
    srcCardId?: number
  ) => {
    addBagToRecord(total, additions);
    surcharges.push({ source, cardId: srcCardId, additions, type });
  };

  // 2. Active Debuff Cost Additions (all stack!)
  if (hasActiveDebuff(player, 3)) {
    pushSurcharge('ดีบัฟ ID 3 (ถนนเป็นหลุมบ่อ)', { material: 1 }, 'debuff', 3);
  }
  if (hasActiveDebuff(player, 6) && card.category === 'สุขภาพ') {
    pushSurcharge('ดีบัฟ ID 6 (ขยะล้นถัง)', { human: 2 }, 'debuff', 6);
  }
  if (hasActiveDebuff(player, 8) && card.star >= 2) {
    pushSurcharge('ดีบัฟ ID 8 (ไฟดับทั้งซอย)', { electric: 2 }, 'debuff', 8);
  }
  if (
    hasActiveDebuff(player, 9) &&
    (card.category === 'อาหาร' || card.category === 'สุขภาพ')
  ) {
    pushSurcharge('ดีบัฟ ID 9 (ยุงลายระบาด)', { water: 2 }, 'debuff', 9);
  }
  if (hasActiveDebuff(player, 10) && card.category === 'การค้า') {
    pushSurcharge('ดีบัฟ ID 10 (ร้านโชห่วยซบเซา)', { material: 2 }, 'debuff', 10);
  }
  if (hasActiveDebuff(player, 11) && (card.cost.human ?? 0) > 0) {
    pushSurcharge('ดีบัฟ ID 11 (สถานีอนามัยปิด)', { human: 2 }, 'debuff', 11);
  }
  if (hasActiveDebuff(player, 13) && card.category === 'โลจิสติกส์') {
    pushSurcharge('ดีบัฟ ID 13 (สะพานไม้ผุพัง)', { material: 2 }, 'debuff', 13);
  }
  if (hasActiveDebuff(player, 17)) {
    pushSurcharge(
      'ดีบัฟ ID 17 (ฝุ่น PM2.5)',
      { human: 2, electric: 1 },
      'debuff',
      17
    );
  }
  if (hasActiveDebuff(player, 19)) {
    pushSurcharge('ดีบัฟ ID 19 (สินค้าเกษตรตกต่ำ)', { money: 1 }, 'debuff', 19);
  }
  if (hasActiveDebuff(player, 20) && card.star >= 2) {
    pushSurcharge('ดีบัฟ ID 20 (โรงพยาบาลแออัด)', { water: 3 }, 'debuff', 20);
  }
  if (hasActiveDebuff(player, 24)) {
    pushSurcharge('ดีบัฟ ID 24 (ขาดแหล่งเงินทุน)', { money: 1 }, 'debuff', 24);
  }
  if (hasActiveDebuff(player, 25)) {
    pushSurcharge('ดีบัฟ ID 25 (วิกฤตพลังงาน)', { electric: 1 }, 'debuff', 25);
  }
  if (hasActiveDebuff(player, 29)) {
    pushSurcharge('ดีบัฟ ID 29 (เศรษฐกิจถดถอย)', { money: 2 }, 'debuff', 29);
  }

  // 3a. Self No-Skill Penalty
  const meetsReq = meetsCardSkillReqs(player, cardId);
  if (!meetsReq && card.noSkillPenalty) {
    pushSurcharge(
      `ขาดสกิลของใบนี้ (ID ${cardId})`,
      card.noSkillPenalty,
      'no_skill',
      cardId
    );
  }

  // 3b. Global No-Skill Auras (from 3-star cards sitting in redCards with active debuff)
  if (
    hasActiveDebuff(player, 26) &&
    (player.skills.health < 2 || player.skills.tech < 2) &&
    card.category === 'สุขภาพ'
  ) {
    pushSurcharge(
      'ออร่าขาดสกิล ID 26 (โรคระบาดครั้งใหญ่)',
      { electric: 2, material: 1 },
      'global_no_skill',
      26
    );
  }
  if (hasActiveDebuff(player, 27) && player.skills.community < 3) {
    pushSurcharge(
      'ออร่าขาดสกิล ID 27 (ขาดแคลนอาหาร)',
      { water: 3, human: 3 },
      'global_no_skill',
      27
    );
  }
  if (hasActiveDebuff(player, 32) && player.skills.economy < 3) {
    pushSurcharge(
      'ออร่าขาดสกิล ID 32 (ความเหลื่อมล้ำ)',
      { money: 1, oil: 1 },
      'global_no_skill',
      32
    );
  }

  return {
    base: { ...card.cost },
    total,
    surcharges,
    hasSurcharge: surcharges.length > 0,
    meetsSkillReq: meetsReq,
  };
}

/**
 * Section 4.2.4: Computes an optimal valid payment plan using Health Lv.1, Tech Lv.1,
 * and Economy Lv.3 ("Money is Power") substitutions. Returns null if player cannot afford.
 */
export function findOptimalPayment(
  player: PlayerState,
  cardId: number
): SolvePaymentPlan | null {
  const card = getCard(cardId);
  const { total } = getEffectiveSolveCost(player, cardId);

  const canHealthSwap =
    player.skills.health >= 1 &&
    (card.category === 'สุขภาพ' || card.category === 'มลพิษ');
  const canTechSwap =
    player.skills.tech >= 1 &&
    (card.category === 'พลังงาน' || card.category === 'โลจิสติกส์');
  const canMoneySub = player.skills.economy >= 3;

  const healthOpts: Array<{ from: 'water' | 'human'; to: 'water' | 'human' } | undefined> =
    [undefined];
  if (canHealthSwap) {
    if (total.human > 0) healthOpts.push({ from: 'water', to: 'human' });
    if (total.water > 0) healthOpts.push({ from: 'human', to: 'water' });
  }

  const techOpts: Array<
    { from: 'electric' | 'material'; to: 'electric' | 'material' } | undefined
  > = [undefined];
  if (canTechSwap) {
    if (total.material > 0) techOpts.push({ from: 'electric', to: 'material' });
    if (total.electric > 0) techOpts.push({ from: 'material', to: 'electric' });
  }

  let bestPlan: { plan: SolvePaymentPlan; extraMoney: number; swaps: number } | null =
    null;

  for (const hSwap of healthOpts) {
    for (const tSwap of techOpts) {
      const req = { ...total };
      if (hSwap) {
        req[hSwap.to] -= 1;
        req[hSwap.from] += 1;
      }
      if (tSwap) {
        req[tSwap.to] -= 1;
        req[tSwap.from] += 1;
      }

      // Check advanced resources first (money can also be needed as extra for economy Lv.3)
      if (player.res.oil < req.oil || player.res.tech < req.tech || player.res.money < req.money) {
        continue;
      }

      // Compute basic deficits
      const pay = emptyRes();
      pay.oil = req.oil;
      pay.tech = req.tech;
      pay.money = req.money;

      let basicDeficit = 0;
      for (const b of BASIC_RESOURCES) {
        const covered = Math.min(player.res[b], req[b]);
        pay[b] = covered;
        basicDeficit += req[b] - covered;
      }

      let extraMoney = 0;
      if (basicDeficit > 0) {
        if (!canMoneySub) continue;
        extraMoney = Math.ceil(basicDeficit / 2);
        if (player.res.money < req.money + extraMoney) continue;
        pay.money += extraMoney;
      }

      const swaps = (hSwap ? 1 : 0) + (tSwap ? 1 : 0);
      const plan: SolvePaymentPlan = {
        pay,
        usedHealthSwap: hSwap,
        usedTechSwap: tSwap,
        moneySubstitutedBasics: basicDeficit > 0 ? basicDeficit : undefined,
      };

      if (
        !bestPlan ||
        extraMoney < bestPlan.extraMoney ||
        (extraMoney === bestPlan.extraMoney && swaps < bestPlan.swaps)
      ) {
        bestPlan = { plan, extraMoney, swaps };
      }
    }
  }

  return bestPlan ? bestPlan.plan : null;
}

/**
 * Validates a custom payment plan (e.g., if player explicitly wants to use Money is Power even when holding basics).
 */
export function validateSolvePayment(
  player: PlayerState,
  cardId: number,
  payment: Record<ResourceKey, number>
): ActionCheckResult {
  const card = getCard(cardId);
  const { total } = getEffectiveSolveCost(player, cardId);

  for (const r of ALL_RESOURCES) {
    if ((payment[r] ?? 0) < 0 || (payment[r] ?? 0) > player.res[r]) {
      return { allowed: false, reason: `ทรัพยากร ${RESOURCE_META[r].thName} ไม่พอจ่าย` };
    }
  }

  // Advanced oil and tech must match exact requirement
  if (payment.oil !== total.oil || payment.tech !== total.tech) {
    return { allowed: false, reason: 'น้ำมันดิบหรือเทคโนโลยีไม่ตรงกับต้นทุน' };
  }
  if (payment.money < total.money) {
    return { allowed: false, reason: 'เงินไม่พอตามต้นทุน' };
  }

  const extraMoney = payment.money - total.money;
  if (extraMoney > 0 && player.skills.economy < 3) {
    return { allowed: false, reason: 'ต้องมีสกิลการค้า Lv.3 จึงจะใช้เงินแทนของทั่วไปได้' };
  }

  // Check if basic differences can be accounted for by Health Lv.1, Tech Lv.1, and Economy Lv.3 (2 basics per extra money)
  const canHealthSwap =
    player.skills.health >= 1 &&
    (card.category === 'สุขภาพ' || card.category === 'มลพิษ');
  const canTechSwap =
    player.skills.tech >= 1 &&
    (card.category === 'พลังงาน' || card.category === 'โลจิสติกส์');

  const hOptions = canHealthSwap ? [-1, 0, 1] : [0];
  const tOptions = canTechSwap ? [-1, 0, 1] : [0];

  for (const h of hOptions) {
    for (const t of tOptions) {
      const reqW = total.water + h;
      const reqH = total.human - h;
      const reqE = total.electric + t;
      const reqM = total.material - t;
      if (reqW < 0 || reqH < 0 || reqE < 0 || reqM < 0) continue;
      if (
        payment.water > reqW ||
        payment.human > reqH ||
        payment.electric > reqE ||
        payment.material > reqM
      ) {
        continue;
      }
      const missingBasics =
        reqW - payment.water + (reqH - payment.human) + (reqE - payment.electric) + (reqM - payment.material);
      if (missingBasics <= extraMoney * 2) {
        return { allowed: true };
      }
    }
  }

  return { allowed: false, reason: 'ยอดจ่ายทรัพยากรไม่ครบตามต้นทุน' };
}

/**
 * Section 4.3: Solve AP cost
 */
export function getSolveApCost(
  state: GameState,
  playerIdx: number,
  cardId: number
): number {
  const player = state.players[playerIdx];
  let apCost = 2;

  if (cardId === 21 && hasActiveDebuff(player, 21)) {
    apCost = 3;
  }

  if ((cardId === 28 || cardId === 31) && player.skills.tech < 3) {
    apCost += 1;
  }

  // Reductions
  if (hasSolved(player, 27)) {
    return 1;
  }

  if (player.skills.tech >= 3 && !state.turn.usedTechLv3) {
    apCost = Math.max(1, apCost - 1);
  }

  return apCost;
}

/**
 * Section 4.4: Tap Green Card AP cost
 */
export function getTapApCost(
  state: GameState,
  playerIdx: number,
  cardId: number,
  isFreeTrigger = false
): number {
  if (isFreeTrigger) return 0;

  const player = state.players[playerIdx];
  const card = getCard(cardId);
  let apCost = card.skillType === '2ap' ? 2 : 1;

  if (card.star === 1 && player.skills.tech >= 2 && !state.turn.usedTechLv2) {
    apCost = 0;
  }

  if (hasActiveDebuff(player, 31)) {
    apCost = Math.max(apCost, 2);
  }

  if (hasActiveDebuff(player, 28)) {
    apCost += 1;
  }

  return apCost;
}

/**
 * Section 4: Central Exchange cost (4 basic, or 5 if ID 29 active without Economy Lv.3)
 */
export function getCentralExchangeBasicCost(player: PlayerState): number {
  return hasActiveDebuff(player, 29) && player.skills.economy < 3 ? 5 : 4;
}

export function getEconLv2BasicCost(player: PlayerState): number {
  return hasActiveDebuff(player, 29) && player.skills.economy < 3 ? 4 : 3;
}

export function getHandCount(player: PlayerState): number {
  return ALL_RESOURCES.reduce((sum, r) => sum + (player.res[r] ?? 0), 0);
}

/**
 * Patch v1.2 (Anti-Soft-Lock): Find the other player holding the most of `res`
 * so when central supply is 0, tokens can be pulled from the richest holder.
 */
export function findRichestOtherPlayer(
  state: GameState,
  excludePlayerIdx: number,
  res: ResourceKey
): number {
  let bestIdx = -1;
  let bestAmt = 0;
  for (let i = 0; i < state.players.length; i++) {
    if (i === excludePlayerIdx) continue;
    const amt = state.players[i].res[res] ?? 0;
    if (amt > bestAmt) {
      bestAmt = amt;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function canObtainResource(
  state: GameState,
  playerIdx: number,
  res: ResourceKey
): boolean {
  return (
    state.supply[res] > 0 || findRichestOtherPlayer(state, playerIdx, res) !== -1
  );
}

function grantResource(
  state: GameState,
  playerIdx: number,
  res: ResourceKey,
  amount: number,
  options?: { fromCardSkill?: boolean }
): number {
  const player = state.players[playerIdx];
  if (amount <= 0) return 0;

  // ID 12: ห้ามรับ 💰 จากทุกแหล่ง
  if (res === 'money' && hasActiveDebuff(player, 12)) {
    return 0;
  }
  // ID 24: ห้ามรับ 💰 จากสกิลการ์ด
  if (res === 'money' && options?.fromCardSkill && hasActiveDebuff(player, 24)) {
    return 0;
  }
  // ID 23: ห้ามรับ 💧 และ 👤 เทิร์นเดียวกัน (นับทุกแหล่ง)
  if (hasActiveDebuff(player, 23)) {
    if (res === 'water' && state.turn.receivedResTypes.includes('human')) {
      return 0;
    }
    if (res === 'human' && state.turn.receivedResTypes.includes('water')) {
      return 0;
    }
  }

  // Patch v1.2: Maximum Hand Size = 20 tokens
  const handSpace = Math.max(0, MAX_HAND_SIZE - getHandCount(player));
  let remaining = Math.min(amount, handSpace);
  if (remaining <= 0) return 0;

  let totalGained = 0;

  // 1. Take from central supply first
  const fromSupply = Math.min(remaining, state.supply[res]);
  if (fromSupply > 0) {
    state.supply[res] -= fromSupply;
    player.res[res] += fromSupply;
    totalGained += fromSupply;
    remaining -= fromSupply;
  }

  // 2. Patch v1.2: If central supply is 0, pull remaining from the player holding the most of `res`
  while (remaining > 0) {
    const richestIdx = findRichestOtherPlayer(state, playerIdx, res);
    if (richestIdx === -1) break;
    const victim = state.players[richestIdx];
    victim.res[res] -= 1;
    player.res[res] += 1;
    totalGained += 1;
    remaining -= 1;
    addLog(
      state,
      `🧲 กองกลาง ${RESOURCE_META[res].icon} หมด! ${player.name} ดึง ${RESOURCE_META[res].icon} x1 จาก ${victim.name} (ผู้ถือมากที่สุด)`
    );
  }

  if (totalGained > 0 && !state.turn.receivedResTypes.includes(res)) {
    state.turn.receivedResTypes.push(res);
  }
  return totalGained;
}

function returnToSupply(
  state: GameState,
  playerIdx: number,
  res: ResourceKey,
  amount: number
): void {
  const player = state.players[playerIdx];
  if (amount <= 0) return;
  if (player.res[res] < amount) {
    throw new Error(`Insufficient ${res} to pay`);
  }
  player.res[res] -= amount;
  state.supply[res] += amount;
}

function refillMarketSlot(state: GameState, star: StarLevel): void {
  const deck = state.decks[star];
  if (deck.length > 0) {
    const nextCard = deck.shift()!;
    state.market[star].push(nextCard);
  }
}

function checkFinalRoundTrigger(state: GameState, playerIdx: number): void {
  const player = state.players[playerIdx];
  if (
    state.finalRoundTriggeredBy === null &&
    player.vp >= state.targetVp
  ) {
    state.finalRoundTriggeredBy = playerIdx;
    addLog(
      state,
      `🔔 ${player.name} ทำแต้มถึง ${player.vp}/${state.targetVp} PT! ประกาศรอบสุดท้าย (เล่นจนครบผู้เล่นคนสุดท้ายของรอบ)`
    );
  }
}

// =====================================================================
// SETUP ACTIONS
// =====================================================================

export function setupPickResource(
  state: GameState,
  res: BasicResourceKey
): GameState {
  if (state.status !== 'setup' || state.setupStage !== 'resources') {
    throw new Error('Not in setup resource picking stage');
  }
  const next = cloneState(state);
  const player = next.players[next.currentPlayerIdx];

  if (player.setupResTypes.includes(res)) {
    throw new Error('ไม่สามารถเลือกทรัพยากรตั้งต้นซ้ำชนิดกันได้');
  }
  if (next.supply[res] <= 0) {
    throw new Error(`ทรัพยากร ${RESOURCE_META[res].thName} ในกองกลางหมดแล้ว`);
  }

  next.supply[res] -= 1;
  player.res[res] += 1;
  player.setupResTypes.push(res);
  player.setupResPicked += 1;

  addLog(
    next,
    `${player.name} เลือกทรัพยากรตั้งต้น ${RESOURCE_META[res].icon} ${RESOURCE_META[res].thName} (${player.setupResPicked}/2)`
  );

  if (player.setupResPicked >= 2) {
    if (next.currentPlayerIdx + 1 < next.players.length) {
      next.currentPlayerIdx += 1;
    } else {
      // Patch v1.1: Cards were already dealt clockwise; start Turn 1 immediately after resource selection!
      next.status = 'playing';
      next.currentPlayerIdx = 0;
      next.turnNumber = 1;
      addLog(
        next,
        `🎬 จบขั้นตอน Setup! เริ่มเทิร์นที่ 1 ของ ${next.players[0].name}`
      );
      runStartPhaseMut(next);
    }
  }

  return next;
}

export function setupDraftCard(state: GameState, cardId: number): GameState {
  if (state.status !== 'setup' || state.setupStage !== 'snake_draft') {
    throw new Error('Not in snake draft stage');
  }
  const next = cloneState(state);
  const marketIdx = next.market[1].indexOf(cardId);
  if (marketIdx === -1) {
    throw new Error(`Card ID ${cardId} is not available in 1-star market`);
  }

  const player = next.players[next.currentPlayerIdx];
  next.market[1].splice(marketIdx, 1);
  player.redCards.push(cardId);
  refillMarketSlot(next, 1);

  const card = getCard(cardId);
  addLog(
    next,
    `${player.name} ดราฟต์ปัญหา ★ #${cardId} "${card.frontName}" (${player.redCards.length}/3)`
  );

  next.draftStep += 1;
  if (next.draftStep < next.draftOrder.length) {
    next.currentPlayerIdx = next.draftOrder[next.draftStep];
  } else {
    next.status = 'playing';
    next.currentPlayerIdx = 0;
    next.turnNumber = 1;
    addLog(next, `🎬 จบขั้นตอน Setup! เริ่มเทิร์นที่ 1 ของ ${next.players[0].name}`);
    runStartPhaseMut(next);
  }

  return next;
}

// =====================================================================
// PHASE 1: START PHASE
// =====================================================================

export function runStartPhaseMut(state: GameState): void {
  const idx = state.currentPlayerIdx;
  const player = state.players[idx];

  // 1. Move nextTurnShielded -> activeShielded
  player.activeShielded = [...player.nextTurnShielded];
  player.nextTurnShielded = [];

  // 2. Untap all green cards and reset turn variables
  for (const g of player.greenCards) {
    g.tapped = false;
  }
  state.turn = createInitialTurnState();

  // 3. Calculate AP
  const id26Debuffed = hasActiveDebuff(player, 26);
  if (id26Debuffed) {
    state.turn.maxAp = 2;
    state.turn.ap = 2;
  } else {
    let ap = 3;
    if (player.skills.community >= 3) ap += 1;
    if (isCardFueled(player, 17)) {
      ap += 1;
      state.turn.gainedId17ApThisTurn = true;
    }
    if (hasSolved(player, 27)) ap += 1;
    state.turn.maxAp = ap;
    state.turn.ap = ap;
  }

  // 4. Start-of-Turn Passives
  const passiveLogs: string[] = [];

  // ID 8: โซลาร์เซลล์ริมทาง -> ⚡ x1 (unless debuff ID 25)
  if (hasSolved(player, 8) && !hasActiveDebuff(player, 25)) {
    const g = grantResource(state, idx, 'electric', 1, { fromCardSkill: true });
    if (g > 0) passiveLogs.push('⚡x1 (ID 8)');
  }

  // ID 11: สถานีอนามัย -> 👤 x1 (respects supply & ID 23)
  if (hasSolved(player, 11)) {
    const g = grantResource(state, idx, 'human', 1, { fromCardSkill: true });
    if (g > 0) passiveLogs.push('👤x1 (ID 11)');
  }

  // ID 32: เมืองแห่งความเสมอภาค (fueled) -> 💰1 🔬1 🛢️1
  if (isCardFueled(player, 32)) {
    const gM = grantResource(state, idx, 'money', 1, { fromCardSkill: true });
    const gT = grantResource(state, idx, 'tech', 1, { fromCardSkill: true });
    const gO = grantResource(state, idx, 'oil', 1, { fromCardSkill: true });
    const got = [
      gM > 0 ? '💰x1' : '',
      gT > 0 ? '🔬x1' : '',
      gO > 0 ? '🛢️x1' : '',
    ].filter(Boolean);
    if (got.length > 0) passiveLogs.push(`${got.join(' ')} (ID 32)`);
  }

  if (passiveLogs.length > 0) {
    addLog(
      state,
      `☀️ Passive เริ่มเทิร์นของ ${player.name}: รับ ${passiveLogs.join(', ')}`
    );
  }
}

export function startTurn(state: GameState): GameState {
  const next = cloneState(state);
  runStartPhaseMut(next);
  return next;
}

// =====================================================================
// ACTION 1: FARM BASIC RESOURCE
// =====================================================================

export function canFarmResource(
  state: GameState,
  playerIdx: number,
  res: BasicResourceKey
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  if (state.turn.ap < 1) {
    return { allowed: false, reason: 'AP ไม่พอ (ต้องใช้ 1 AP)' };
  }
  if (!canObtainResource(state, playerIdx, res)) {
    return {
      allowed: false,
      reason: `กองกลาง ${RESOURCE_META[res].icon} ${RESOURCE_META[res].thName} เหลือ 0 และไม่มีผู้เล่นอื่นถืออยู่`,
    };
  }

  const player = state.players[playerIdx];

  if (getHandCount(player) >= MAX_HAND_SIZE) {
    return {
      allowed: false,
      reason: `ทรัพยากรในมือเต็ม ${MAX_HAND_SIZE}/${MAX_HAND_SIZE} ชิ้นแล้ว (ต้องใช้หรือแลกก่อน)`,
    };
  }

  if (res === 'water' && hasActiveDebuff(player, 1)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 1: ห้ามฟาร์ม 💧' };
  }
  if (res === 'electric' && hasActiveDebuff(player, 2)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 2: ห้ามฟาร์ม ⚡' };
  }
  if (res === 'human' && hasActiveDebuff(player, 4)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 4: ห้ามฟาร์ม 👤' };
  }
  if (res === 'material' && hasActiveDebuff(player, 22)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 22: ห้ามฟาร์ม 🧱' };
  }

  if (hasActiveDebuff(player, 16) && state.turn.farmCount >= 1) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 16: ฟาร์มได้ไม่เกิน 1 ครั้ง/เทิร์น' };
  }
  if (hasActiveDebuff(player, 5) && state.turn.farmCount >= 2) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 5: ฟาร์มได้สูงสุด 2 ครั้ง/เทิร์น' };
  }

  if (
    player.skills.community < 1 &&
    state.turn.farmedTypes.includes(res)
  ) {
    return {
      allowed: false,
      reason: 'ห้ามฟาร์มทรัพยากรชนิดเดิมซ้ำในเทิร์นเดียว (ต้องอัปเกษตร Lv.1)',
    };
  }

  if (hasActiveDebuff(player, 23)) {
    if (res === 'water' && state.turn.receivedResTypes.includes('human')) {
      return {
        allowed: false,
        reason: 'ติดดีบัฟ ID 23: รับ 👤 ไปแล้วในเทิร์นนี้ ห้ามรับ 💧',
      };
    }
    if (res === 'human' && state.turn.receivedResTypes.includes('water')) {
      return {
        allowed: false,
        reason: 'ติดดีบัฟ ID 23: รับ 💧 ไปแล้วในเทิร์นนี้ ห้ามรับ 👤',
      };
    }
  }

  return { allowed: true };
}

export function farmResource(
  state: GameState,
  res: BasicResourceKey
): GameState {
  const check = canFarmResource(state, state.currentPlayerIdx, res);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot farm resource');

  const next = cloneState(state);
  const idx = next.currentPlayerIdx;
  const player = next.players[idx];

  const desiredQty =
    player.skills.community >= 2 && next.turn.farmCount === 0 ? 2 : 1;

  next.turn.ap -= 1;
  const gained = grantResource(next, idx, res, desiredQty);
  next.turn.farmCount += 1;
  if (!next.turn.farmedTypes.includes(res)) {
    next.turn.farmedTypes.push(res);
  }

  addLog(
    next,
    `${player.name} ฟาร์ม ${RESOURCE_META[res].icon} ${RESOURCE_META[res].thName} x${gained} (-1 AP)`
  );

  return next;
}

// =====================================================================
// ACTION 2: TAP GREEN CARD
// =====================================================================

export function canTapGreenCard(
  state: GameState,
  playerIdx: number,
  cardId: number,
  isFreeTrigger = false
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }

  const player = state.players[playerIdx];
  const card = getCard(cardId);
  const inst = player.greenCards.find((g) => g.id === cardId);

  if (!inst) return { allowed: false, reason: 'ไม่มีการ์ดใบนี้ในโซนสีเขียว' };
  if (card.skillType === 'passive') {
    return { allowed: false, reason: 'การ์ด Passive ทำงานอัตโนมัติ ไม่ต้องกดใช้งาน' };
  }
  if (inst.tapped) return { allowed: false, reason: 'การ์ดใบนี้ถูกใช้งานแล้วในเทิร์นนี้' };

  if (!isFreeTrigger && hasActiveDebuff(player, 18) && state.turn.greenTapCount >= 1) {
    return {
      allowed: false,
      reason: 'ติดดีบัฟ ID 18: ใช้การ์ดที่แก้แล้วได้ไม่เกิน 1 ใบ/เทิร์น',
    };
  }

  const apCost = getTapApCost(state, playerIdx, cardId, isFreeTrigger);
  if (state.turn.ap < apCost) {
    return { allowed: false, reason: `AP ไม่พอ (ต้องใช้ ${apCost} AP)` };
  }

  // Debuff ID 7: ห้ามกดใช้การ์ดที่ให้ 💧
  if (hasActiveDebuff(player, 7) && card.produces?.includes('water')) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 7: ห้ามกดใช้การ์ดที่ให้ 💧' };
  }
  // Debuff ID 25: ห้ามใช้การ์ดให้ ⚡
  if (hasActiveDebuff(player, 25) && card.produces?.includes('electric')) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 25: ห้ามใช้การ์ดที่ให้ ⚡' };
  }
  // Debuff ID 12 / 24 on money-only card (ID 12)
  if (cardId === 12 && (hasActiveDebuff(player, 12) || hasActiveDebuff(player, 24))) {
    return {
      allowed: false,
      reason: hasActiveDebuff(player, 12)
        ? 'ติดดีบัฟ ID 12: ห้ามรับ 💰 จากทุกแหล่ง'
        : 'ติดดีบัฟ ID 24: ห้ามรับ 💰 จากสกิลการ์ด',
    };
  }

  // Debuff ID 23: block cards that strictly produce water/human when conflicted
  if (hasActiveDebuff(player, 23)) {
    if (cardId === 1 && state.turn.receivedResTypes.includes('human')) {
      return { allowed: false, reason: 'ติดดีบัฟ ID 23: รับ 👤 ไปแล้วในเทิร์นนี้ ห้ามรับ 💧' };
    }
    if (cardId === 4 && state.turn.receivedResTypes.includes('water')) {
      return { allowed: false, reason: 'ติดดีบัฟ ID 23: รับ 💧 ไปแล้วในเทิร์นนี้ ห้ามรับ 👤' };
    }
  }

  // Extra resource costs
  if (card.tapExtraCost?.fixed) {
    for (const [r, qty] of Object.entries(card.tapExtraCost.fixed) as [
      ResourceKey,
      number,
    ][]) {
      if (player.res[r] < qty) {
        return {
          allowed: false,
          reason: `ต้องจ่าย ${RESOURCE_META[r].icon} ${RESOURCE_META[r].thName} x${qty}`,
        };
      }
    }
  }
  if (card.tapExtraCost?.anyBasicCount) {
    const totalBasics = BASIC_RESOURCES.reduce((s, r) => s + player.res[r], 0);
    if (totalBasics < card.tapExtraCost.anyBasicCount) {
      return {
        allowed: false,
        reason: `ต้องมีของทั่วไปอย่างน้อย ${card.tapExtraCost.anyBasicCount} ชิ้น`,
      };
    }
  }

  // ID 20 requires at least 1 red card to shield
  if (card.isShieldAction && player.redCards.length === 0) {
    return { allowed: false, reason: 'ไม่มีการ์ดปัญหาสีแดงให้ป้องกันดีบัฟ' };
  }

  // ID 31 requires at least 1 other untapped active green card
  if (card.isSmartCityAi) {
    const otherActives = player.greenCards.filter((g) => {
      if (g.id === 31 || g.tapped) return false;
      const def = getCard(g.id);
      return def.skillType !== 'passive' && def.star <= 3;
    });
    if (otherActives.length === 0) {
      return { allowed: false, reason: 'ไม่มีการ์ด Active อื่นที่พร้อมใช้งาน' };
    }
  }

  return { allowed: true };
}

function executeSingleGreenCardMut(
  state: GameState,
  cardId: number,
  options: TapCardOptions,
  isFreeTrigger: boolean
): void {
  const idx = state.currentPlayerIdx;
  const player = state.players[idx];
  const card = getCard(cardId);
  const inst = player.greenCards.find((g) => g.id === cardId);
  if (!inst || inst.tapped) {
    throw new Error(`Card ID ${cardId} cannot be tapped`);
  }

  const check = canTapGreenCard(state, idx, cardId, isFreeTrigger);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot tap green card');

  const apCost = getTapApCost(state, idx, cardId, isFreeTrigger);

  // Track Tech Lv.2 free 1-star usage
  if (
    !isFreeTrigger &&
    card.star === 1 &&
    player.skills.tech >= 2 &&
    !state.turn.usedTechLv2
  ) {
    state.turn.usedTechLv2 = true;
  }

  state.turn.ap -= apCost;
  inst.tapped = true;
  if (!isFreeTrigger) {
    state.turn.greenTapCount += 1;
  }

  // Pay extra costs
  if (card.tapExtraCost?.fixed) {
    for (const [r, qty] of Object.entries(card.tapExtraCost.fixed) as [
      ResourceKey,
      number,
    ][]) {
      returnToSupply(state, idx, r, qty);
    }
  }
  if (card.tapExtraCost?.anyBasicCount) {
    const payBasic = options.payBasic ?? {};
    const totalPaid = BASIC_RESOURCES.reduce(
      (s, r) => s + (payBasic[r] ?? 0),
      0
    );
    if (totalPaid !== card.tapExtraCost.anyBasicCount) {
      throw new Error(
        `ต้องเลือกจ่ายของทั่วไปให้ครบ ${card.tapExtraCost.anyBasicCount} ชิ้น`
      );
    }
    for (const r of BASIC_RESOURCES) {
      const q = payBasic[r] ?? 0;
      if (q > 0) returnToSupply(state, idx, r, q);
    }
  }

  // Helper to apply flexible picks
  const applyPicks = (
    allowed: BasicResourceKey[],
    expectedCount: number
  ): string[] => {
    const picks = options.pickResources ?? {};
    let pickedSum = 0;
    const gainedStr: string[] = [];

    for (const [r, qty] of Object.entries(picks) as [BasicResourceKey, number][]) {
      if (!qty || qty <= 0) continue;
      if (!allowed.includes(r)) {
        throw new Error(`ไม่สามารถเลือก ${RESOURCE_META[r].thName} จากการ์ดใบนี้ได้`);
      }
      if (r === 'water' && hasActiveDebuff(player, 7)) {
        throw new Error('ติดดีบัฟ ID 7: ห้ามรับ 💧 จากการ์ด');
      }
      if (r === 'electric' && hasActiveDebuff(player, 25)) {
        throw new Error('ติดดีบัฟ ID 25: ห้ามรับ ⚡ จากการ์ด');
      }
      pickedSum += qty;
    }

    if (pickedSum > expectedCount) {
      throw new Error(`เลือกทรัพยากรเกิน ${expectedCount} ชิ้น`);
    }

    for (const [r, qty] of Object.entries(picks) as [BasicResourceKey, number][]) {
      if (!qty || qty <= 0) continue;
      const g = grantResource(state, idx, r, qty, { fromCardSkill: true });
      if (g > 0) gainedStr.push(`${RESOURCE_META[r].icon}x${g}`);
    }
    return gainedStr;
  };

  const gainedSummary: string[] = [];
  const grant = (r: ResourceKey, qty: number) => {
    const g = grantResource(state, idx, r, qty, { fromCardSkill: true });
    if (g > 0) gainedSummary.push(`${RESOURCE_META[r].icon}x${g}`);
  };

  switch (cardId) {
    case 1:
      grant('water', 2);
      break;
    case 2:
      grant('electric', 2);
      break;
    case 3:
      grant('material', 2);
      break;
    case 4:
      grant('human', 2);
      break;
    case 5:
      grant('water', 1);
      grant('human', 1);
      break;
    case 6:
      grant('material', 1);
      grant('electric', 1);
      break;
    case 7:
      grant('water', 1);
      grant('material', 1);
      break;
    case 9:
      grant('water', 1);
      grant('electric', 1);
      break;
    case 10:
      gainedSummary.push(...applyPicks(['water', 'electric', 'material'], 3));
      break;
    case 12:
      grant('money', 1);
      break;
    case 13:
      grant('oil', 1);
      break;
    case 14:
      grant('tech', 1);
      break;
    case 15:
      grant('water', 2);
      grant('human', 1);
      break;
    case 16:
      grant('oil', 1);
      grant('electric', 1);
      break;
    case 18:
      grant('electric', 3);
      break;
    case 19:
      grant('money', 1);
      gainedSummary.push(
        ...applyPicks(['water', 'electric', 'human', 'material'], 1)
      );
      break;
    case 20: {
      const targetId = options.shieldCardId ?? player.redCards[0];
      if (!targetId || !player.redCards.includes(targetId)) {
        throw new Error('ต้องเลือกการ์ดปัญหาสีแดง 1 ใบเพื่อป้องกันดีบัฟในเทิร์นถัดไป');
      }
      if (!player.nextTurnShielded.includes(targetId)) {
        player.nextTurnShielded.push(targetId);
      }
      gainedSummary.push(`🛡️ ป้องกันดีบัฟ #${targetId} เทิร์นถัดไป`);
      break;
    }
    case 21:
      grant('tech', 1);
      grant('material', 1);
      break;
    case 22:
      grant('oil', 1);
      grant('material', 1);
      break;
    case 23:
      gainedSummary.push(
        ...applyPicks(['water', 'electric', 'human', 'material'], 3)
      );
      break;
    case 24:
      grant('money', 1);
      gainedSummary.push(
        ...applyPicks(['water', 'electric', 'human', 'material'], 2)
      );
      break;
    case 25:
      grant('oil', 1);
      grant('tech', 1);
      grant('money', 1);
      break;
    case 31: {
      const triggers = options.freeTriggerIds ?? [];
      if (triggers.length === 0) {
        throw new Error('ต้องเลือกการ์ด Active อย่างน้อย 1 ใบ (ผลรวมดาวไม่เกิน 3 ดาว)');
      }
      const unique = new Set(triggers);
      if (unique.size !== triggers.length) {
        throw new Error('ไม่สามารถเลือกการ์ดใบเดิมซ้ำใน Smart City AI ได้');
      }
      if (triggers.includes(31)) {
        throw new Error('Smart City AI ไม่สามารถสั่งทำงานตัวเองได้');
      }
      const totalStars = triggers.reduce((s, id) => s + getCard(id).star, 0);
      if (totalStars > 3) {
        throw new Error(
          `ผลรวมดาวของการ์ดที่เลือกเกิน 3 ดาว (${totalStars} ดาว)`
        );
      }

      addLog(
        state,
        `🤖 ${player.name} เปิดใช้งาน Smart City AI (#31) (-${apCost} AP) สั่งทำงาน ${triggers.map((id) => `#${id}`).join(', ')}`
      );

      for (const tid of triggers) {
        const subOpts = options.freeTriggerOptions?.[tid] ?? {};
        executeSingleGreenCardMut(state, tid, subOpts, true);
      }
      return;
    }
    default:
      throw new Error(`Card ID ${cardId} has no active skill`);
  }

  addLog(
    state,
    `⚡ ${player.name} ใช้งาน #${cardId} "${card.backName}" (${isFreeTrigger ? '0 AP ฟรี AI' : `-${apCost} AP`}) → ${gainedSummary.join(' ') || 'สำเร็จ'}`
  );
}

export function tapGreenCard(
  state: GameState,
  cardId: number,
  options: TapCardOptions = {}
): GameState {
  const next = cloneState(state);
  executeSingleGreenCardMut(next, cardId, options, false);
  return next;
}

// =====================================================================
// ACTION 3: SOLVE PROBLEM CARD
// =====================================================================

export function canSolveCard(
  state: GameState,
  playerIdx: number,
  cardId: number
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }

  const player = state.players[playerIdx];
  if (!player.redCards.includes(cardId)) {
    return { allowed: false, reason: 'ไม่มีการ์ดปัญหาใบนี้ในเมืองของคุณ' };
  }

  const apCost = getSolveApCost(state, playerIdx, cardId);
  if (state.turn.ap < apCost) {
    return { allowed: false, reason: `AP ไม่พอ (ต้องใช้ ${apCost} AP)` };
  }

  const plan = findOptimalPayment(player, cardId);
  if (!plan) {
    return { allowed: false, reason: 'ทรัพยากรไม่พอจ่ายตามต้นทุนสุทธิ' };
  }

  return { allowed: true };
}

export function solveProblemCard(
  state: GameState,
  cardId: number,
  options?: {
    customPayment?: Record<ResourceKey, number>;
    healthLv3Refund?: 'water' | 'human';
  }
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canSolveCard(state, idx, cardId);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot solve card');

  const next = cloneState(state);
  const player = next.players[idx];
  const card = getCard(cardId);

  // Determine payment
  let pay: Record<ResourceKey, number>;
  if (options?.customPayment) {
    const val = validateSolvePayment(player, cardId, options.customPayment);
    if (!val.allowed) throw new Error(val.reason ?? 'Invalid payment');
    pay = options.customPayment;
  } else {
    const optimal = findOptimalPayment(player, cardId);
    if (!optimal) throw new Error('ทรัพยากรไม่พอจ่าย');
    pay = optimal.pay;
  }

  // Compute AP cost & track Tech Lv.3 usage
  const hadId27 = hasSolved(player, 27);
  const apCost = getSolveApCost(next, idx, cardId);
  if (!hadId27 && player.skills.tech >= 3 && !next.turn.usedTechLv3) {
    next.turn.usedTechLv3 = true;
  }
  next.turn.ap -= apCost;

  // Pay resources back to supply
  for (const r of ALL_RESOURCES) {
    if (pay[r] > 0) {
      returnToSupply(next, idx, r, pay[r]);
    }
  }

  // Check ID 32 debuff BEFORE removing red card (Wait: if solving ID 32 itself, is ID 32 still active during solve?
  // Bible says: "แต้มชนะจากการแก้ปัญหาทุกใบลดลง -1 VP" while ID 32 is active in redCards; solving ID 32 triggers VP penalty too unless ignored/shielded.)
  const vpPenalty = hasActiveDebuff(player, 32) ? 1 : 0;
  const gainedVp = Math.max(0, card.vp - vpPenalty);

  // Flip red -> green (Untapped, usable immediately!)
  player.redCards = player.redCards.filter((id) => id !== cardId);
  player.ignoredDebuffs = player.ignoredDebuffs.filter((id) => id !== cardId);
  player.activeShielded = player.activeShielded.filter((id) => id !== cardId);
  player.nextTurnShielded = player.nextTurnShielded.filter((id) => id !== cardId);

  player.greenCards.push({
    id: cardId,
    tapped: false,
    tucked: {},
  });

  player.vp += gainedVp;
  player.skillPt += card.skillPt;
  next.solvedHistory.push({
    turn: next.turnNumber,
    playerId: player.id,
    cardId,
  });

  // Health Lv.3 refund: gain water or human x1 (respects supply & ID 23)
  let refundText = '';
  if (player.skills.health >= 3) {
    const preferred = options?.healthLv3Refund ?? 'water';
    const fallback: 'water' | 'human' = preferred === 'water' ? 'human' : 'water';
    let got = grantResource(next, idx, preferred, 1);
    let actualRes: 'water' | 'human' = preferred;
    if (got === 0) {
      got = grantResource(next, idx, fallback, 1);
      actualRes = fallback;
    }
    if (got > 0) {
      refundText = ` • คืน ${RESOURCE_META[actualRes].icon}x1 (สุขภาพ Lv.3)`;
    }
  }

  addLog(
    next,
    `✅ ${player.name} แก้ปัญหา #${cardId} "${card.frontName}" → "${card.backName}" (-${apCost} AP) รับ +${gainedVp} VP, +${card.skillPt} PT${vpPenalty ? ' (โดนหัก ID 32)' : ''}${refundText}`
  );

  checkFinalRoundTrigger(next, idx);
  return next;
}

// =====================================================================
// PATCH v1.1 ANTI-SOFT-LOCK: SWAP RED PROBLEM CARD WITH MARKET (3 AP)
// =====================================================================

export function canSwapProblemCard(
  state: GameState,
  playerIdx: number,
  redCardId: number
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  if (state.turn.ap < 3) {
    return { allowed: false, reason: 'AP ไม่พอ (การสับเปลี่ยนปัญหาต้องใช้ 3 AP)' };
  }
  const player = state.players[playerIdx];
  if (!player.redCards.includes(redCardId)) {
    return { allowed: false, reason: 'ไม่มีการ์ดปัญหาใบนี้ในเมืองของคุณ' };
  }
  if (totalMarketCards(state) === 0) {
    return { allowed: false, reason: 'ไม่มีการ์ดเหลือในตลาดกลางให้สับเปลี่ยน' };
  }
  return { allowed: true };
}

export function swapProblemCard(
  state: GameState,
  redCardId: number,
  marketStar: StarLevel,
  marketCardId: number
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canSwapProblemCard(state, idx, redCardId);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot swap problem card');

  const next = cloneState(state);
  const player = next.players[idx];
  const mIdx = next.market[marketStar].indexOf(marketCardId);
  if (mIdx === -1) {
    throw new Error(`การ์ด #${marketCardId} ไม่ได้อยู่ในตลาดกลางระดับ ${marketStar} ดาว`);
  }

  const oldCard = getCard(redCardId);
  const newCard = getCard(marketCardId);

  next.turn.ap -= 3;

  // Replace red card in player's city
  const rIdx = player.redCards.indexOf(redCardId);
  player.redCards[rIdx] = marketCardId;
  player.ignoredDebuffs = player.ignoredDebuffs.filter((id) => id !== redCardId);
  player.activeShielded = player.activeShielded.filter((id) => id !== redCardId);
  player.nextTurnShielded = player.nextTurnShielded.filter((id) => id !== redCardId);

  // Put old card back to market/deck cleanly
  if (oldCard.star === marketStar) {
    next.market[marketStar][mIdx] = redCardId;
  } else {
    next.market[marketStar].splice(mIdx, 1);
    refillMarketSlot(next, marketStar);
    next.decks[oldCard.star].push(redCardId);
  }

  addLog(
    next,
    `🔀 ${player.name} สับเปลี่ยนปัญหา #${redCardId} "${oldCard.frontName}" ↔ #${marketCardId} "${newCard.frontName}" (-3 AP)`
  );

  return next;
}

// =====================================================================
// ACTION 4: CENTRAL EXCHANGE (4 or 5 Basic -> 1 Advanced, 1 AP)
// =====================================================================

export function canCentralExchange(
  state: GameState,
  playerIdx: number,
  payBasic: Partial<Record<BasicResourceKey, number>>,
  targetAdv: AdvancedResourceKey
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  if (state.turn.ap < 1) {
    return { allowed: false, reason: 'AP ไม่พอ (ต้องใช้ 1 AP)' };
  }
  if (!canObtainResource(state, playerIdx, targetAdv)) {
    return {
      allowed: false,
      reason: `กองกลาง ${RESOURCE_META[targetAdv].icon} เหลือ 0 และไม่มีผู้เล่นอื่นถืออยู่`,
    };
  }

  const player = state.players[playerIdx];
  if (targetAdv === 'money' && hasActiveDebuff(player, 12)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 12: ห้ามรับ 💰 จากทุกแหล่ง' };
  }

  const requiredBasics = getCentralExchangeBasicCost(player);
  let sum = 0;
  for (const r of BASIC_RESOURCES) {
    const q = payBasic[r] ?? 0;
    if (q < 0 || q > player.res[r]) {
      return { allowed: false, reason: `ทรัพยากร ${RESOURCE_META[r].thName} ไม่พอ` };
    }
    sum += q;
  }

  if (sum !== requiredBasics) {
    return {
      allowed: false,
      reason: `ต้องจ่ายของทั่วไปรวม ${requiredBasics} ชิ้น (ตอนนี้เลือก ${sum})`,
    };
  }

  return { allowed: true };
}

export function centralExchange(
  state: GameState,
  payBasic: Partial<Record<BasicResourceKey, number>>,
  targetAdv: AdvancedResourceKey
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canCentralExchange(state, idx, payBasic, targetAdv);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot exchange');

  const next = cloneState(state);
  const player = next.players[idx];
  next.turn.ap -= 1;

  for (const r of BASIC_RESOURCES) {
    const q = payBasic[r] ?? 0;
    if (q > 0) returnToSupply(next, idx, r, q);
  }
  grantResource(next, idx, targetAdv, 1);

  addLog(
    next,
    `🔄 ${player.name} แลกกองกลาง → รับ ${RESOURCE_META[targetAdv].icon} ${RESOURCE_META[targetAdv].thName} x1 (-1 AP)`
  );
  return next;
}

// =====================================================================
// ACTION 5: UPGRADE SKILL TREE (0 AP)
// =====================================================================

export function canUpgradeSkill(
  state: GameState,
  playerIdx: number,
  skill: SkillKey
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }

  const player = state.players[playerIdx];
  const curLv = player.skills[skill];
  if (curLv >= 3) return { allowed: false, reason: 'อัปเกรดถึงระดับสูงสุด (Lv.3) แล้ว' };

  if (skill === 'tech' && hasActiveDebuff(player, 14)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 14: ห้ามอัป Skill Tree สายเทคโนโลยี' };
  }

  const nextLv = (curLv + 1) as 1 | 2 | 3;
  const cost = SKILL_UPGRADE_COSTS[nextLv];
  if (player.skillPt < cost) {
    return { allowed: false, reason: `Skill PT ไม่พอ (ต้องการ ${cost} PT)` };
  }

  return { allowed: true };
}

export function upgradeSkill(state: GameState, skill: SkillKey): GameState {
  const idx = state.currentPlayerIdx;
  const check = canUpgradeSkill(state, idx, skill);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot upgrade skill');

  const next = cloneState(state);
  const player = next.players[idx];
  const nextLv = (player.skills[skill] + 1) as 1 | 2 | 3;
  const cost = SKILL_UPGRADE_COSTS[nextLv];

  player.skillPt -= cost;
  player.skills[skill] = nextLv;

  let firstMoverMsg = '';
  if (nextLv === 3 && next.firstMover[skill] === null) {
    next.firstMover[skill] = player.id;
    player.vp += 1;
    firstMoverMsg = ' 🏆 คนแรกถึง Lv.3 รับโบนัส +1 VP!';
  }

  addLog(
    next,
    `🌳 ${player.name} อัปเกรดสาย ${skill} → Lv.${nextLv} (-${cost} PT)${firstMoverMsg}`
  );

  checkFinalRoundTrigger(next, idx);
  return next;
}

// =====================================================================
// ACTION 6: FREE SKILLS & PASSIVE TUCKING (0 AP)
// =====================================================================

export function canUseEconLv1(
  state: GameState,
  playerIdx: number,
  giveRes: BasicResourceKey,
  getRes: BasicResourceKey
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  const player = state.players[playerIdx];
  if (player.skills.economy < 1) {
    return { allowed: false, reason: 'ต้องมีสายการค้า Lv.1' };
  }
  if (state.turn.usedEconLv1) {
    return { allowed: false, reason: 'ใช้สกิลการค้า Lv.1 ไปแล้วในเทิร์นนี้' };
  }
  if (giveRes === getRes) {
    return { allowed: false, reason: 'ต้องเลือกเปลี่ยนเป็นทรัพยากรชนิดอื่น' };
  }
  if (player.res[giveRes] < 1) {
    return { allowed: false, reason: `ไม่มี ${RESOURCE_META[giveRes].thName} ในมือ` };
  }
  if (!canObtainResource(state, playerIdx, getRes)) {
    return { allowed: false, reason: `กองกลาง ${RESOURCE_META[getRes].thName} เหลือ 0 และไม่มีผู้เล่นอื่นถืออยู่` };
  }
  if (hasActiveDebuff(player, 23)) {
    if (getRes === 'water' && state.turn.receivedResTypes.includes('human')) {
      return { allowed: false, reason: 'ติดดีบัฟ ID 23: รับ 👤 ไปแล้วในเทิร์นนี้ ห้ามรับ 💧' };
    }
    if (getRes === 'human' && state.turn.receivedResTypes.includes('water')) {
      return { allowed: false, reason: 'ติดดีบัฟ ID 23: รับ 💧 ไปแล้วในเทิร์นนี้ ห้ามรับ 👤' };
    }
  }
  return { allowed: true };
}

export function useEconLv1(
  state: GameState,
  giveRes: BasicResourceKey,
  getRes: BasicResourceKey
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canUseEconLv1(state, idx, giveRes, getRes);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot use Econ Lv.1');

  const next = cloneState(state);
  const player = next.players[idx];
  returnToSupply(next, idx, giveRes, 1);
  grantResource(next, idx, getRes, 1);
  next.turn.usedEconLv1 = true;

  addLog(
    next,
    `💱 ${player.name} ใช้ตลาดเสรี (การค้า Lv.1): สลับ ${RESOURCE_META[giveRes].icon} → ${RESOURCE_META[getRes].icon} (0 AP)`
  );
  return next;
}

export function canUseEconLv2(
  state: GameState,
  playerIdx: number,
  payBasic: Partial<Record<BasicResourceKey, number>>,
  targetAdv: AdvancedResourceKey
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  const player = state.players[playerIdx];
  if (player.skills.economy < 2) {
    return { allowed: false, reason: 'ต้องมีสายการค้า Lv.2' };
  }
  if (state.turn.usedEconLv2) {
    return { allowed: false, reason: 'ใช้สกิลการค้า Lv.2 ไปแล้วในเทิร์นนี้' };
  }
  if (!canObtainResource(state, playerIdx, targetAdv)) {
    return { allowed: false, reason: `กองกลาง ${RESOURCE_META[targetAdv].thName} เหลือ 0 และไม่มีผู้เล่นอื่นถืออยู่` };
  }
  if (targetAdv === 'money' && hasActiveDebuff(player, 12)) {
    return { allowed: false, reason: 'ติดดีบัฟ ID 12: ห้ามรับ 💰 จากทุกแหล่ง' };
  }

  const req = getEconLv2BasicCost(player);
  let sum = 0;
  for (const r of BASIC_RESOURCES) {
    const q = payBasic[r] ?? 0;
    if (q < 0 || q > player.res[r]) {
      return { allowed: false, reason: `ทรัพยากร ${RESOURCE_META[r].thName} ไม่พอ` };
    }
    sum += q;
  }
  if (sum !== req) {
    return { allowed: false, reason: `ต้องจ่ายของทั่วไปรวม ${req} ชิ้น` };
  }
  return { allowed: true };
}

export function useEconLv2(
  state: GameState,
  payBasic: Partial<Record<BasicResourceKey, number>>,
  targetAdv: AdvancedResourceKey
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canUseEconLv2(state, idx, payBasic, targetAdv);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot use Econ Lv.2');

  const next = cloneState(state);
  const player = next.players[idx];
  for (const r of BASIC_RESOURCES) {
    const q = payBasic[r] ?? 0;
    if (q > 0) returnToSupply(next, idx, r, q);
  }
  grantResource(next, idx, targetAdv, 1);
  next.turn.usedEconLv2 = true;

  addLog(
    next,
    `🏦 ${player.name} ใช้นายทุนชุมชน (การค้า Lv.2): แลกรับ ${RESOURCE_META[targetAdv].icon} x1 ฟรี (0 AP)`
  );
  return next;
}

export function canToggleIgnoreDebuff(
  state: GameState,
  playerIdx: number,
  cardId: number
): ActionCheckResult {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    return { allowed: false, reason: 'ไม่อยู่ในช่วง Action Phase' };
  }
  if (playerIdx !== state.currentPlayerIdx) {
    return { allowed: false, reason: 'ไม่ใช่เทิร์นของคุณ' };
  }
  const player = state.players[playerIdx];
  if (player.skills.health < 2) {
    return { allowed: false, reason: 'ต้องมีสายสุขภาพ Lv.2 ขึ้นไป' };
  }
  if (!player.redCards.includes(cardId)) {
    return { allowed: false, reason: 'การ์ดไม่ได้อยู่ในโซนปัญหาสีแดง' };
  }

  // Always allowed to un-ignore
  if (player.ignoredDebuffs.includes(cardId)) {
    return { allowed: true };
  }

  const card = getCard(cardId);
  if (player.skills.health === 2 && card.star > 2) {
    return {
      allowed: false,
      reason: 'สุขภาพ Lv.2 เพิกเฉยได้เฉพาะการ์ด 1–2 ดาว (ต้องอัป Lv.3 เพื่อเพิกเฉย 3 ดาว)',
    };
  }

  return { allowed: true };
}

export function toggleIgnoreDebuff(
  state: GameState,
  cardId: number
): GameState {
  const idx = state.currentPlayerIdx;
  const check = canToggleIgnoreDebuff(state, idx, cardId);
  if (!check.allowed) throw new Error(check.reason ?? 'Cannot toggle ignore');

  const next = cloneState(state);
  const player = next.players[idx];

  if (player.ignoredDebuffs.includes(cardId)) {
    player.ignoredDebuffs = player.ignoredDebuffs.filter((id) => id !== cardId);
    addLog(next, `🩺 ${player.name} ยกเลิกการเพิกเฉยดีบัฟ #${cardId}`);
  } else {
    const maxSlots = player.skills.health >= 3 ? 2 : 1;
    if (player.ignoredDebuffs.length >= maxSlots) {
      player.ignoredDebuffs.shift(); // Swap oldest target cleanly
    }
    player.ignoredDebuffs.push(cardId);
    addLog(
      next,
      `🩺 ${player.name} เพิกเฉยดีบัฟ #${cardId} "${getCard(cardId).frontName}" (สุขภาพ Lv.${player.skills.health})`
    );
  }
  return next;
}

export function tuckResource(
  state: GameState,
  cardId: number,
  res: ResourceKey
): GameState {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    throw new Error('วางทรัพยากรใต้การ์ดได้เฉพาะช่วง Action Phase');
  }
  const next = cloneState(state);
  const player = next.players[next.currentPlayerIdx];
  const card = getCard(cardId);
  const inst = player.greenCards.find((g) => g.id === cardId);

  if (!inst || !card.tuckReq || !card.tuckReq[res]) {
    throw new Error('การ์ดนี้ไม่รองรับการวางทรัพยากรชนิดนี้');
  }
  const currentTucked = inst.tucked[res] ?? 0;
  const maxReq = card.tuckReq[res]!;
  if (currentTucked >= maxReq) {
    throw new Error('วางทรัพยากรชนิดนี้ครบตามเงื่อนไขแล้ว');
  }
  if (player.res[res] < 1) {
    throw new Error(`ไม่มี ${RESOURCE_META[res].thName} ในมือ`);
  }

  player.res[res] -= 1;
  inst.tucked[res] = currentTucked + 1;

  // Section 4.5: If ID 17 becomes fueled mid-turn and hasn't granted +1 AP this turn (and not debuffed by ID 26)
  if (
    cardId === 17 &&
    isCardFueled(player, 17) &&
    !next.turn.gainedId17ApThisTurn &&
    !hasActiveDebuff(player, 26)
  ) {
    next.turn.ap += 1;
    next.turn.maxAp += 1;
    next.turn.gainedId17ApThisTurn = true;
    addLog(
      next,
      `🌬️ ${player.name} วาง 👤 ครบใต้ ID 17 (เครื่องฟอกอากาศ) รับ +1 AP ทันที!`
    );
  } else {
    addLog(
      next,
      `📥 ${player.name} วาง ${RESOURCE_META[res].icon} ไว้ใต้การ์ด #${cardId} "${card.backName}"`
    );
  }

  return next;
}

export function untuckResource(
  state: GameState,
  cardId: number,
  res: ResourceKey
): GameState {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    throw new Error('ดึงทรัพยากรออกจากใต้การ์ดได้เฉพาะช่วง Action Phase');
  }
  const next = cloneState(state);
  const player = next.players[next.currentPlayerIdx];
  const inst = player.greenCards.find((g) => g.id === cardId);
  if (!inst || (inst.tucked[res] ?? 0) < 1) {
    throw new Error('ไม่มีทรัพยากรชนิดนี้ใต้การ์ด');
  }

  inst.tucked[res] = (inst.tucked[res] ?? 1) - 1;
  if (inst.tucked[res] === 0) delete inst.tucked[res];
  player.res[res] += 1;

  addLog(
    next,
    `📤 ${player.name} ดึง ${RESOURCE_META[res].icon} กลับจากใต้การ์ด #${cardId}`
  );
  return next;
}

// =====================================================================
// PHASE 3: END PHASE (DISCARD -> REFILL -> TURN ADVANCE / GAME END)
// =====================================================================

export function getRequiredEndDiscardCount(player: PlayerState): number {
  let req = 0;
  if (hasActiveDebuff(player, 15)) req += 2;
  if (hasActiveDebuff(player, 27)) req += 2;
  const totalBasics = BASIC_RESOURCES.reduce((s, r) => s + player.res[r], 0);
  return Math.min(req, totalBasics);
}

export function totalMarketCards(state: GameState): number {
  return (
    state.market[1].length + state.market[2].length + state.market[3].length
  );
}

function finalizeTurnOrAdvanceMut(state: GameState): void {
  const nextIdx = (state.currentPlayerIdx + 1) % state.players.length;

  // Section 3.3 Final Round Fairness:
  // If finalRoundTriggeredBy !== null and current player is the last player of the round (nextIdx === 0) -> END GAME!
  if (state.finalRoundTriggeredBy !== null && nextIdx === 0) {
    state.status = 'ended';
    state.turn.endPhaseStep = null;
    state.turn.ap = 0;
    addLog(state, `🏁 จบเกม! ครบเทิร์นรอบสุดท้ายของผู้เล่นทุกคนแล้ว กำลังสรุปคะแนน...`);
    return;
  }

  state.currentPlayerIdx = nextIdx;
  if (nextIdx === 0) {
    state.turnNumber += 1;
  }
  addLog(
    state,
    `▶️ เริ่มเทิร์นของ ${state.players[nextIdx].name} (รอบที่ ${state.turnNumber})`
  );
  runStartPhaseMut(state);
}

function proceedToRefillOrAdvanceMut(state: GameState): void {
  const player = state.players[state.currentPlayerIdx];
  if (player.redCards.length < 3 && totalMarketCards(state) > 0) {
    state.turn.endPhaseStep = 'refill';
    return;
  }
  finalizeTurnOrAdvanceMut(state);
}

export function beginEndPhase(state: GameState): GameState {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== null) {
    throw new Error('Cannot end turn right now');
  }

  const next = cloneState(state);
  const player = next.players[next.currentPlayerIdx];

  const reqDiscard = getRequiredEndDiscardCount(player);
  if (reqDiscard > 0) {
    next.turn.endPhaseStep = 'discard';
    addLog(
      next,
      `⚠️ จบเทิร์น: ${player.name} ต้องทิ้งของทั่วไป ${reqDiscard} ชิ้นจากดีบัฟ`
    );
    return next;
  }

  proceedToRefillOrAdvanceMut(next);
  return next;
}

export function submitEndPhaseDiscard(
  state: GameState,
  discards: Partial<Record<BasicResourceKey, number>>
): GameState {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== 'discard') {
    throw new Error('Not in end phase discard step');
  }

  const next = cloneState(state);
  const idx = next.currentPlayerIdx;
  const player = next.players[idx];
  const req = getRequiredEndDiscardCount(player);

  let sum = 0;
  for (const r of BASIC_RESOURCES) {
    const q = discards[r] ?? 0;
    if (q < 0 || q > player.res[r]) {
      throw new Error(`ทรัพยากร ${RESOURCE_META[r].thName} ไม่พอทิ้ง`);
    }
    sum += q;
  }

  if (sum !== req) {
    throw new Error(`ต้องเลือกทิ้งของทั่วไปให้ครบ ${req} ชิ้น`);
  }

  const parts: string[] = [];
  for (const r of BASIC_RESOURCES) {
    const q = discards[r] ?? 0;
    if (q > 0) {
      returnToSupply(next, idx, r, q);
      parts.push(`${RESOURCE_META[r].icon}x${q}`);
    }
  }
  addLog(next, `🗑️ ${player.name} ทิ้งของทั่วไปคืนกองกลาง: ${parts.join(' ')}`);

  proceedToRefillOrAdvanceMut(next);
  return next;
}

export function pickRefillCard(
  state: GameState,
  star: StarLevel,
  cardId: number
): GameState {
  if (state.status !== 'playing' || state.turn.endPhaseStep !== 'refill') {
    throw new Error('Not in end phase refill step');
  }

  const next = cloneState(state);
  const player = next.players[next.currentPlayerIdx];
  const idxInMarket = next.market[star].indexOf(cardId);
  if (idxInMarket === -1) {
    throw new Error(`Card ID ${cardId} is not in ${star}-star market`);
  }

  next.market[star].splice(idxInMarket, 1);
  player.redCards.push(cardId);
  refillMarketSlot(next, star);

  const card = getCard(cardId);
  addLog(
    next,
    `📥 ${player.name} รับปัญหาใหม่ ${'★'.repeat(star)} #${cardId} "${card.frontName}" เข้าเมือง (${player.redCards.length}/3)`
  );

  proceedToRefillOrAdvanceMut(next);
  return next;
}
