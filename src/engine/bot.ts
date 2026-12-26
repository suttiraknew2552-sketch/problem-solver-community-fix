import {
  ADVANCED_RESOURCES,
  BASIC_RESOURCES,
  getCard,
} from './cards';
import { isCardFueled } from './scoring';
import {
  beginEndPhase,
  canCentralExchange,
  canFarmResource,
  canSolveCard,
  canTapGreenCard,
  canToggleIgnoreDebuff,
  canUpgradeSkill,
  canUseEconLv1,
  canUseEconLv2,
  centralExchange,
  farmResource,
  getCentralExchangeBasicCost,
  getEconLv2BasicCost,
  getEffectiveSolveCost,
  getRequiredEndDiscardCount,
  hasActiveDebuff,
  pickRefillCard,
  setupDraftCard,
  setupPickResource,
  solveProblemCard,
  submitEndPhaseDiscard,
  tapGreenCard,
  toggleIgnoreDebuff,
  tuckResource,
  upgradeSkill,
  useEconLv1,
  useEconLv2,
} from './rules';
import {
  AdvancedResourceKey,
  BasicResourceKey,
  GameState,
  PlayerState,
  ResourceKey,
  SkillKey,
  StarLevel,
  TapCardOptions,
} from './types';

function computeNeededResources(player: PlayerState): Record<ResourceKey, number> {
  const deficit: Record<ResourceKey, number> = {
    water: 0,
    electric: 0,
    human: 0,
    material: 0,
    oil: 0,
    tech: 0,
    money: 0,
  };

  for (const cardId of player.redCards) {
    const { total } = getEffectiveSolveCost(player, cardId);
    for (const [r, qty] of Object.entries(total) as [ResourceKey, number][]) {
      const miss = Math.max(0, qty - player.res[r]);
      deficit[r] += miss;
    }
  }
  return deficit;
}

function selectBasicPayment(
  player: PlayerState,
  count: number,
  deficit: Record<ResourceKey, number>
): Partial<Record<BasicResourceKey, number>> | null {
  const totalBasics = BASIC_RESOURCES.reduce((s, r) => s + player.res[r], 0);
  if (totalBasics < count) return null;

  // Prefer spending basic resources we have in surplus (least needed first)
  const pool = [...BASIC_RESOURCES].sort(
    (a, b) => player.res[b] - deficit[b] - (player.res[a] - deficit[a])
  );

  const chosen: Partial<Record<BasicResourceKey, number>> = {};
  let left = count;
  for (const r of pool) {
    const avail = player.res[r];
    if (avail <= 0 || left <= 0) continue;
    const take = Math.min(avail, left);
    chosen[r] = take;
    left -= take;
  }
  return left === 0 ? chosen : null;
}

function chooseBestFlexiblePicks(
  state: GameState,
  player: PlayerState,
  allowed: BasicResourceKey[],
  count: number,
  deficit: Record<ResourceKey, number>
): Partial<Record<BasicResourceKey, number>> {
  const picks: Partial<Record<BasicResourceKey, number>> = {};
  const tempSupply = { ...state.supply };
  let pickedWater = state.turn.receivedResTypes.includes('water');
  let pickedHuman = state.turn.receivedResTypes.includes('human');
  const id23 = hasActiveDebuff(player, 23);

  for (let i = 0; i < count; i++) {
    const candidates = allowed.filter((r) => {
      if (tempSupply[r] <= 0) return false;
      if (r === 'water' && hasActiveDebuff(player, 7)) return false;
      if (r === 'electric' && hasActiveDebuff(player, 25)) return false;
      if (id23 && r === 'water' && pickedHuman) return false;
      if (id23 && r === 'human' && pickedWater) return false;
      return true;
    });
    if (candidates.length === 0) break;

    candidates.sort(
      (a, b) =>
        deficit[b] - (picks[b] ?? 0) - (deficit[a] - (picks[a] ?? 0)) ||
        player.res[a] - player.res[b]
    );
    const pick = candidates[0];
    picks[pick] = (picks[pick] ?? 0) + 1;
    tempSupply[pick] -= 1;
    if (pick === 'water') pickedWater = true;
    if (pick === 'human') pickedHuman = true;
  }
  return picks;
}

function buildTapOptionsForCard(
  state: GameState,
  player: PlayerState,
  cardId: number,
  deficit: Record<ResourceKey, number>
): TapCardOptions | null {
  const card = getCard(cardId);
  const opts: TapCardOptions = {};

  if (cardId === 12) {
    const pay = selectBasicPayment(player, 3, deficit);
    if (!pay) return null;
    opts.payBasic = pay;
  } else if (cardId === 10) {
    opts.pickResources = chooseBestFlexiblePicks(
      state,
      player,
      ['water', 'electric', 'material'],
      3,
      deficit
    );
  } else if (cardId === 19) {
    opts.pickResources = chooseBestFlexiblePicks(
      state,
      player,
      BASIC_RESOURCES,
      1,
      deficit
    );
  } else if (cardId === 23) {
    opts.pickResources = chooseBestFlexiblePicks(
      state,
      player,
      BASIC_RESOURCES,
      3,
      deficit
    );
  } else if (cardId === 24) {
    opts.pickResources = chooseBestFlexiblePicks(
      state,
      player,
      BASIC_RESOURCES,
      2,
      deficit
    );
  } else if (cardId === 20) {
    // Shield highest-severity red card
    const sorted = [...player.redCards].sort(
      (a, b) => getCard(b).star - getCard(a).star
    );
    if (sorted.length === 0) return null;
    opts.shieldCardId = sorted[0];
  } else if (cardId === 31) {
    const candidates = player.greenCards
      .filter((g) => {
        if (g.id === 31 || g.tapped) return false;
        const c = getCard(g.id);
        if (c.skillType === 'passive') return false;
        return canTapGreenCard(state, state.currentPlayerIdx, g.id, true).allowed;
      })
      .sort((a, b) => getCard(b.id).star - getCard(a.id).star);

    const chosen: number[] = [];
    const subOpts: Record<number, Omit<TapCardOptions, 'freeTriggerIds' | 'freeTriggerOptions'>> = {};
    let starSum = 0;
    for (const g of candidates) {
      const s = getCard(g.id).star;
      if (starSum + s <= 3) {
        const sub = buildTapOptionsForCard(state, player, g.id, deficit);
        if (sub) {
          chosen.push(g.id);
          subOpts[g.id] = sub;
          starSum += s;
        }
      }
    }
    if (chosen.length === 0) return null;
    opts.freeTriggerIds = chosen;
    opts.freeTriggerOptions = subOpts;
  }

  return opts;
}

/**
 * Executes ONE smart AI step and returns the updated GameState.
 * Follows the 6-Priority Heuristics from Section 7.2 of the Game Bible.
 */
export function runBotStep(state: GameState): GameState {
  if (state.status === 'ended' || state.status === 'lobby') return state;
  const idx = state.currentPlayerIdx;
  const player = state.players[idx];
  if (!player.isBot) return state;

  // 1. Setup Stage: Pick 2 distinct basic resources
  if (state.status === 'setup' && state.setupStage === 'resources') {
    const preferredOrder: BasicResourceKey[] = [
      'human',
      'material',
      'electric',
      'water',
    ];
    const pick = preferredOrder.find(
      (r) => !player.setupResTypes.includes(r) && state.supply[r] > 0
    );
    if (!pick) return state;
    return setupPickResource(state, pick);
  }

  // 2. Setup Stage: Snake Draft 1-star card
  if (state.status === 'setup' && state.setupStage === 'snake_draft') {
    const available = [...state.market[1]];
    if (available.length === 0) return state;
    // Prefer passives (ID 8, 11) and strong producers (ID 1..4) with low cost
    const rankDraft = (id: number) => {
      if (id === 8 || id === 11) return 100;
      if (id === 12 || id === 13 || id === 14) return 70;
      const c = getCard(id);
      const totalCost = Object.values(c.cost).reduce((s, v) => s + (v ?? 0), 0);
      return 60 - totalCost * 5;
    };
    available.sort((a, b) => rankDraft(b) - rankDraft(a));
    return setupDraftCard(state, available[0]);
  }

  // 3. End Phase: Discard
  if (state.turn.endPhaseStep === 'discard') {
    const req = getRequiredEndDiscardCount(player);
    const deficit = computeNeededResources(player);
    const chosen = selectBasicPayment(player, req, deficit) ?? {};
    return submitEndPhaseDiscard(state, chosen);
  }

  // 4. End Phase: Refill Red Cards
  if (state.turn.endPhaseStep === 'refill') {
    const nearEnd =
      player.vp >= state.targetVp - 4 || state.finalRoundTriggeredBy !== null;
    const totalSkills =
      player.skills.economy +
      player.skills.health +
      player.skills.tech +
      player.skills.community;

    // Pick star tier matching player progression
    const starOrder: StarLevel[] =
      nearEnd || totalSkills >= 4
        ? [3, 2, 1]
        : totalSkills >= 2
          ? [2, 1, 3]
          : [1, 2, 3];

    for (const star of starOrder) {
      if (state.market[star].length > 0) {
        // Avoid crippling ID 26/29/32 unless we meet skill reqs or can solve soon
        const ranked = [...state.market[star]].sort((a, b) => {
          const costA = Object.values(getEffectiveSolveCost(player, a).total).reduce(
            (s, v) => s + v,
            0
          );
          const costB = Object.values(getEffectiveSolveCost(player, b).total).reduce(
            (s, v) => s + v,
            0
          );
          return costA - costB;
        });
        return pickRefillCard(state, star, ranked[0]);
      }
    }
    return state;
  }

  // ==================== ACTION PHASE HEURISTICS ====================

  // Smart Health Lv.2-3 Debuff Ignore check (0 AP)
  if (player.skills.health >= 2) {
    const maxSlots = player.skills.health >= 3 ? 2 : 1;
    if (player.ignoredDebuffs.length < maxSlots) {
      const dangerous = [...player.redCards]
        .filter((id) => !player.ignoredDebuffs.includes(id))
        .filter((id) => canToggleIgnoreDebuff(state, idx, id).allowed)
        .sort((a, b) => {
          const sev = (id: number) =>
            [26, 29, 32, 27, 25, 17, 19, 24, 12, 23].includes(id)
              ? 100 + id
              : getCard(id).star * 10;
          return sev(b) - sev(a);
        });
      if (dangerous.length > 0) {
        return toggleIgnoreDebuff(state, dangerous[0]);
      }
    }
  }

  // PRIORITY 1: Upgrade Skill Tree matching red cards in hand or First-Mover Lv.3 bonus
  const skillScores: Array<{ skill: SkillKey; score: number }> = [];
  const allSkills: SkillKey[] = ['community', 'tech', 'economy', 'health'];
  for (const sk of allSkills) {
    if (!canUpgradeSkill(state, idx, sk).allowed) continue;
    let score = 10;
    // Matches red card skill requirement?
    for (const rid of player.redCards) {
      const req = getCard(rid).skillReqs?.[sk];
      if (req && player.skills[sk] < req) score += 60;
    }
    // First-Mover Lv.3 bonus available?
    if (player.skills[sk] === 2 && state.firstMover[sk] === null) {
      score += 80;
    }
    // Early community Lv.2 or tech Lv.2 is huge tempo
    if (sk === 'community' && player.skills[sk] < 2) score += 25;
    if (sk === 'tech' && player.skills[sk] < 2) score += 20;
    skillScores.push({ skill: sk, score });
  }
  if (skillScores.length > 0) {
    skillScores.sort((a, b) => b.score - a.score);
    return upgradeSkill(state, skillScores[0].skill);
  }

  // PRIORITY 2: Tuck resources under Passive cards (ID 17 AP, ID 32 Income, ID 28-30 Endgame)
  const nearEndgame =
    state.finalRoundTriggeredBy !== null ||
    state.players.some((p) => p.vp >= state.targetVp - 3);
  const tuckPriority = nearEndgame ? [17, 32, 28, 29, 30] : [17, 32];
  for (const cid of tuckPriority) {
    const inst = player.greenCards.find((g) => g.id === cid);
    if (!inst || isCardFueled(player, cid)) continue;
    const req = getCard(cid).tuckReq;
    if (!req) continue;
    for (const [r, qty] of Object.entries(req) as [ResourceKey, number][]) {
      if ((inst.tucked[r] ?? 0) < qty && player.res[r] >= 1) {
        return tuckResource(state, cid, r);
      }
    }
  }

  // PRIORITY 3: Solve any affordable red card immediately (prioritize severe debuffs & endgame)
  const solvable = player.redCards.filter(
    (id) => canSolveCard(state, idx, id).allowed
  );
  if (solvable.length > 0) {
    const solveScore = (id: number) => {
      const c = getCard(id);
      let s = c.vp * 30;
      if ([26, 29, 32, 27, 25, 17, 30].includes(id)) s += 50;
      if (id === 27 || id === 25 || id === 31) s += 40;
      return s;
    };
    solvable.sort((a, b) => solveScore(b) - solveScore(a));
    return solveProblemCard(state, solvable[0]);
  }

  const deficit = computeNeededResources(player);

  // PRIORITY 4: Tap high-value green cards (ID 25, 31, advanced generators, 0-AP tech Lv.2, basic producers)
  const tappable = player.greenCards
    .filter((g) => canTapGreenCard(state, idx, g.id, false).allowed)
    .map((g) => ({
      id: g.id,
      opts: buildTapOptionsForCard(state, player, g.id, deficit),
    }))
    .filter((x): x is { id: number; opts: TapCardOptions } => x.opts !== null);

  if (tappable.length > 0) {
    const tapValue = (id: number) => {
      if (id === 25) return 120;
      if (id === 31) return 110;
      if ([19, 21, 22, 24, 16].includes(id)) return 85;
      if (id === 15 || id === 18 || id === 23 || id === 10) return 75;
      if (id === 20) return 40;
      if ([12, 13, 14].includes(id)) {
        const prod = getCard(id).produces?.[0];
        return prod && deficit[prod] > 0 ? 90 : 30;
      }
      const c = getCard(id);
      let val = 55;
      if (c.produces?.some((r) => deficit[r] > 0)) val += 20;
      return val;
    };
    tappable.sort((a, b) => tapValue(b.id) - tapValue(a.id));
    return tapGreenCard(state, tappable[0].id, tappable[0].opts);
  }

  // PRIORITY 5: Economy Lv.1 / Lv.2 & Central Exchange when missing advanced resources
  const neededAdv = ADVANCED_RESOURCES.filter(
    (r) => deficit[r] > 0 && state.supply[r] > 0
  ).sort((a, b) => deficit[b] - deficit[a]);

  if (neededAdv.length > 0) {
    const target = neededAdv[0];
    // Try Econ Lv.2 (0 AP!)
    if (player.skills.economy >= 2 && !state.turn.usedEconLv2) {
      const req = getEconLv2BasicCost(player);
      const pay = selectBasicPayment(player, req, deficit);
      if (pay && canUseEconLv2(state, idx, pay, target).allowed) {
        return useEconLv2(state, pay, target);
      }
    }
    // Try Central Exchange (1 AP)
    const exReq = getCentralExchangeBasicCost(player);
    const exPay = selectBasicPayment(player, exReq, deficit);
    if (exPay && canCentralExchange(state, idx, exPay, target).allowed) {
      return centralExchange(state, exPay, target);
    }
  }

  // Try Econ Lv.1 free basic swap if we have surplus of one basic and deficit of another
  if (player.skills.economy >= 1 && !state.turn.usedEconLv1) {
    const surplus = BASIC_RESOURCES.find((r) => player.res[r] > deficit[r] && player.res[r] >= 2);
    const missing = BASIC_RESOURCES.find((r) => deficit[r] > 0 && state.supply[r] > 0 && r !== surplus);
    if (surplus && missing && canUseEconLv1(state, idx, surplus, missing).allowed) {
      return useEconLv1(state, surplus, missing);
    }
  }

  // PRIORITY 6: Farm most needed basic resource
  const farmable = BASIC_RESOURCES.filter(
    (r) => canFarmResource(state, idx, r).allowed
  );
  if (farmable.length > 0) {
    farmable.sort(
      (a, b) => deficit[b] - deficit[a] || player.res[a] - player.res[b]
    );
    return farmResource(state, farmable[0]);
  }

  // No useful actions left -> End Phase
  return beginEndPhase(state);
}
