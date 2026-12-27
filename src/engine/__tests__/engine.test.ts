import { describe, expect, it } from 'vitest';
import { CARDS_DATA, INITIAL_SUPPLY } from '../cards';
import { runBotStep } from '../bot';
import {
  beginEndPhase,
  canFarmResource,
  canSwapProblemCard,
  canTapGreenCard,
  canUpgradeSkill,
  canUseEconLv1,
  centralExchange,
  createGameState,
  farmResource,
  findOptimalPayment,
  getCentralExchangeBasicCost,
  getEffectiveSolveCost,
  getHandCount,
  getSolveApCost,
  getTapApCost,
  pickRefillCard,
  setupPickResource,
  solveProblemCard,
  startTurn,
  submitEndPhaseDiscard,
  swapProblemCard,
  tapGreenCard,
  toggleIgnoreDebuff,
  tuckResource,
  untuckResource,
  upgradeSkill,
  useEconLv1,
} from '../rules';
import { calculateScoreBreakdown, getRankedPlayers } from '../scoring';
import { BasicResourceKey, GameState } from '../types';

function makeDeterministicRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function fastForwardSetup(playerCount: number, isBotAll = false): GameState {
  let state = createGameState(
    Array.from({ length: playerCount }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      isBot: isBotAll,
    })),
    { rng: makeDeterministicRng(123) }
  );

  // Patch v1.1: Cards are dealt clockwise first; players then pick 2 distinct basic resources
  const picks: BasicResourceKey[] = ['water', 'electric'];
  for (let p = 0; p < playerCount; p++) {
    state = setupPickResource(state, picks[0]);
    state = setupPickResource(state, picks[1]);
  }
  return state;
}

describe('Problem Solver: Community Fix! — Engine QA Suite (Bible Section 8)', () => {
  it('Card registry contains all 32 cards with proper asset paths & Patch v1.1 supply (20 basic x4 + 10 adv x3 = 110)', () => {
    expect(CARDS_DATA).toHaveLength(32);
    expect(INITIAL_SUPPLY.water).toBe(20);
    expect(INITIAL_SUPPLY.oil).toBe(10);
    const totalSupply = Object.values(INITIAL_SUPPLY).reduce((s, n) => s + n, 0);
    expect(totalSupply).toBe(110);
    expect(CARDS_DATA[0].frontImage).toBe('/assets/cards/card_01_front.png');
    expect(CARDS_DATA[31].backImage).toBe('/assets/cards/card_32_back.png');
  });

  it('QA 1 (Patch v1.1): Clockwise 3-card deal first -> then each player picks 2 distinct basic resources', () => {
    let state = createGameState(
      [
        { name: 'P1', isBot: false },
        { name: 'P2', isBot: false },
        { name: 'P3', isBot: false },
        { name: 'P4', isBot: false },
      ],
      { rng: makeDeterministicRng(7) }
    );

    expect(state.targetVp).toBe(12);
    // All 4 players immediately receive 3 one-star cards clockwise (12 total), leaving 2 in 1★ market & 0 in deck
    expect(state.players.every((p) => p.redCards.length === 3)).toBe(true);
    expect(state.decks[1]).toHaveLength(0);
    expect(state.market[1]).toHaveLength(2);
    expect(state.market[2]).toHaveLength(3);
    expect(state.market[3]).toHaveLength(2);

    // Prevent picking duplicate basic resource in setup
    state = setupPickResource(state, 'water');
    expect(() => setupPickResource(state, 'water')).toThrow();
    state = setupPickResource(state, 'human');

    // Remaining 3 players pick 2 distinct basics -> transitions straight to playing!
    for (let i = 1; i < 4; i++) {
      expect(state.currentPlayerIdx).toBe(i);
      state = setupPickResource(state, 'electric');
      state = setupPickResource(state, 'material');
    }

    expect(state.status).toBe('playing');
    expect(state.turnNumber).toBe(1);
    expect(state.currentPlayerIdx).toBe(0);
  });

  it('Patch v1.2: Max Hand Size (20 tokens), Pull from Richest Player when Supply is 0 & 3 AP Problem Card Swap', () => {
    let state = fastForwardSetup(3);
    const p0 = state.players[0];
    p0.res = { water: 10, electric: 10, human: 0, material: 0, oil: 0, tech: 0, money: 0 };
    expect(getHandCount(p0)).toBe(20);

    // Hand full (20/20) -> cannot farm
    expect(canFarmResource(state, 0, 'human').allowed).toBe(false);

    // Pull from richest other player when central supply is 0!
    p0.res = { water: 0, electric: 0, human: 0, material: 0, oil: 0, tech: 0, money: 0 };
    state.players[1].res.human = 2;
    state.players[2].res.human = 5; // P3 is richest in human!
    state.supply.human = 0;

    expect(canFarmResource(state, 0, 'human').allowed).toBe(true);
    state = farmResource(state, 'human');
    expect(state.players[0].res.human).toBe(1);
    expect(state.players[2].res.human).toBe(4); // pulled from P3 (richest)!
    expect(state.players[1].res.human).toBe(2); // P2 untouched

    // Swap red card with central market for 3 AP
    state.turn.ap = 3;
    const oldRed = state.players[0].redCards[0];
    const marketCard = state.market[1][0];
    expect(canSwapProblemCard(state, 0, oldRed).allowed).toBe(true);
    state = swapProblemCard(state, oldRed, 1, marketCard);
    expect(state.turn.ap).toBe(0);
    expect(state.players[0].redCards).toContain(marketCard);
    expect(state.players[0].redCards).not.toContain(oldRed);
    expect(state.market[1]).toContain(oldRed);
  });

  it('QA 2: Supply Limit (when supply=0 and no other player holds resource -> blocked; solving returns resources immediately to supply)', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];
    p0.redCards = [1]; // cost: H1 M1 E1
    p0.res = {
      water: 0,
      electric: 1,
      human: 1,
      material: 1,
      oil: 0,
      tech: 0,
      money: 0,
    };
    state.players[1].res.water = 0;
    state.supply.water = 0;

    // Cannot farm water when supply is 0 and no other player holds water
    const farmCheck = canFarmResource(state, 0, 'water');
    expect(farmCheck.allowed).toBe(false);

    // Solving ID 1 returns E1, H1, M1 to supply immediately
    const prevE = state.supply.electric;
    const prevH = state.supply.human;
    const prevM = state.supply.material;

    state = solveProblemCard(state, 1);
    expect(state.supply.electric).toBe(prevE + 1);
    expect(state.supply.human).toBe(prevH + 1);
    expect(state.supply.material).toBe(prevM + 1);
  });

  it('QA 3: ID 17 (👤x2) & ID 27 & Community Lv.3 (=6 AP) vs ID 26 Override (=2 AP) & recovery after ignoring/solving ID 26', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];

    p0.skills.community = 3;
    p0.skills.health = 3;
    p0.greenCards = [
      { id: 17, tapped: false, tucked: { human: 2 } },
      { id: 27, tapped: false, tucked: {} },
    ];
    p0.redCards = [26]; // Active ID 26 debuff

    // Start turn with ID 26 active -> forced to 2 AP
    state = startTurn(state);
    expect(state.turn.ap).toBe(2);
    expect(state.turn.maxAp).toBe(2);

    // Ignore ID 26 via Health Lv.3 -> next turn restores full 6 AP (3 base + 1 comm + 1 ID17 + 1 ID27)
    state = toggleIgnoreDebuff(state, 26);
    state = startTurn(state);
    expect(state.turn.ap).toBe(6);
    expect(state.turn.maxAp).toBe(6);

    // Also verify mid-turn tucking of ID 17 grants +1 AP immediately
    state.players[0].greenCards[0].tucked = { human: 1 };
    state.players[0].res.human = 1;
    state = startTurn(state);
    expect(state.turn.ap).toBe(5); // 3 + 1 comm + 1 ID27 (ID17 not fueled yet)
    state = tuckResource(state, 17, 'human');
    expect(state.turn.ap).toBe(6);
    expect(state.turn.gainedId17ApThisTurn).toBe(true);
  });

  it('QA 4: ID 23 Cross-Source Block (receiving 💧 from farm/green/swap blocks receiving 👤 from ANY source in the same turn)', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];
    p0.redCards = [23];
    p0.skills.economy = 1;
    p0.res.material = 1;
    p0.greenCards = [
      { id: 4, tapped: false, tucked: {} }, // gives human x2
      { id: 1, tapped: false, tucked: {} }, // gives water x2
    ];
    state = startTurn(state);

    // Farm water -> blocks human from farm, green card ID 4, and Econ Lv.1 swap
    state = farmResource(state, 'water');
    expect(canFarmResource(state, 0, 'human').allowed).toBe(false);
    expect(canTapGreenCard(state, 0, 4).allowed).toBe(false);
    expect(canUseEconLv1(state, 0, 'material', 'human').allowed).toBe(false);

    // Reverse direction: receive human via Econ Lv.1 -> blocks water from farm & ID 1
    state = startTurn(state);
    state.players[0].res.material = 1;
    state = useEconLv1(state, 'material', 'human');
    expect(canFarmResource(state, 0, 'water').allowed).toBe(false);
    expect(canTapGreenCard(state, 0, 1).allowed).toBe(false);
  });

  it('QA 5: ID 28 / ID 31 AP Stacking (Tap: ID 31 min 2 AP, ID 28 +1 AP -> 3 AP; Solve without Tech Lv.3: +1 AP)', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];
    p0.skills.tech = 2; // Tech Lv.2 normally makes 1-star card 0 AP
    p0.redCards = [28, 31];
    p0.greenCards = [
      { id: 1, tapped: false, tucked: {} }, // 1★ 1ap
      { id: 16, tapped: false, tucked: {} }, // 2★ 2ap
    ];
    state = startTurn(state);

    // Tap 1-star with Tech Lv.2 (0 AP) -> ID 31 forces max(0, 2) = 2 -> ID 28 adds +1 = 3 AP!
    expect(getTapApCost(state, 0, 1, false)).toBe(3);
    // Tap 2-star (2 AP) -> ID 31 max(2, 2) = 2 -> ID 28 adds +1 = 3 AP!
    expect(getTapApCost(state, 0, 16, false)).toBe(3);
    // Free trigger (ID 31 AI) is always 0 AP
    expect(getTapApCost(state, 0, 1, true)).toBe(0);

    // Solve ID 28 & ID 31 without Tech Lv.3 -> base 2 + 1 = 3 AP
    expect(getSolveApCost(state, 0, 28)).toBe(3);
    expect(getSolveApCost(state, 0, 31)).toBe(3);

    // With Tech Lv.3 -> base 2 - 1 (once/turn) = 1 AP
    state.players[0].skills.tech = 3;
    expect(getSolveApCost(state, 0, 28)).toBe(1);
    expect(getSolveApCost(state, 0, 31)).toBe(1);
  });

  it('QA 6: ID 31 Smart City AI triggers active cards with sum(stars) <= 3 for 0 AP while enforcing resource/debuff rules', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];
    p0.redCards = [];
    p0.res = { water: 0, electric: 0, human: 0, material: 0, oil: 0, tech: 0, money: 0 };
    p0.greenCards = [
      { id: 31, tapped: false, tucked: {} },
      { id: 1, tapped: false, tucked: {} }, // 1★ -> W2
      { id: 2, tapped: false, tucked: {} }, // 1★ -> E2
      { id: 3, tapped: false, tucked: {} }, // 1★ -> M2
      { id: 16, tapped: false, tucked: {} }, // 2★ -> O1 E1
    ];
    state = startTurn(state);
    expect(state.turn.ap).toBe(3);

    // Sum of stars > 3 must throw (2 + 1 + 1 = 4)
    expect(() =>
      tapGreenCard(state, 31, { freeTriggerIds: [16, 1, 2] })
    ).toThrow();

    // Valid: three 1-star cards (1+1+1 = 3 stars) for just 1 AP total!
    const after3 = tapGreenCard(state, 31, { freeTriggerIds: [1, 2, 3] });
    expect(after3.turn.ap).toBe(2); // only 1 AP spent for ID 31
    expect(after3.players[0].res.water).toBe(2);
    expect(after3.players[0].res.electric).toBe(2);
    expect(after3.players[0].res.material).toBe(2);
    expect(after3.players[0].greenCards.find((g) => g.id === 31)?.tapped).toBe(true);
    expect(after3.players[0].greenCards.find((g) => g.id === 1)?.tapped).toBe(true);

    // Debuff enforcement inside ID 31: if ID 7 active, triggering ID 1 (produces water) must fail
    const withDebuff = { ...state, players: state.players.map((p, i) => (i === 0 ? { ...p, redCards: [7] } : p)) };
    expect(() =>
      tapGreenCard(withDebuff, 31, { freeTriggerIds: [1, 2] })
    ).toThrow();
  });

  it('QA 7: Final Round Fairness (P1 triggers target -> P2, P3, P4 finish their turns; P4 triggers -> ends right after P4)', () => {
    // Case A: Player 1 (index 0) triggers target in 4-player game (target = 12)
    let state = fastForwardSetup(4);
    state.players[0].vp = 11;
    state.players[0].redCards = [1, 2, 3];
    state.players[0].res = { water: 5, electric: 5, human: 5, material: 5, oil: 0, tech: 0, money: 0 };

    state = solveProblemCard(state, 1); // +1 VP -> 12 VP -> triggers final round!
    expect(state.finalRoundTriggeredBy).toBe(0);
    expect(state.status).toBe('playing');

    // End P1 turn (refill 1 card -> advances to P2)
    state = beginEndPhase(state);
    state = pickRefillCard(state, 1, state.market[1][0]);
    expect(state.status).toBe('playing');
    expect(state.currentPlayerIdx).toBe(1);

    // P2 ends -> P3
    state = beginEndPhase(state);
    expect(state.status).toBe('playing');
    expect(state.currentPlayerIdx).toBe(2);

    // P3 ends -> P4
    state = beginEndPhase(state);
    expect(state.status).toBe('playing');
    expect(state.currentPlayerIdx).toBe(3);

    // P4 ends -> GAME ENDS!
    state = beginEndPhase(state);
    expect(state.status).toBe('ended');

    // Case B: Last player (index 3) triggers target -> game ends immediately after their turn
    let stateB = fastForwardSetup(4);
    stateB.currentPlayerIdx = 3;
    stateB = startTurn(stateB);
    stateB.players[3].vp = 11;
    stateB.players[3].redCards = [1, 2, 3];
    stateB.players[3].res = { water: 5, electric: 5, human: 5, material: 5, oil: 0, tech: 0, money: 0 };
    stateB = solveProblemCard(stateB, 1);
    expect(stateB.finalRoundTriggeredBy).toBe(3);

    stateB = beginEndPhase(stateB);
    stateB = pickRefillCard(stateB, 1, stateB.market[1][0]);
    expect(stateB.status).toBe('ended');
  });

  it('QA 8: Endgame Scoring, Untucking Penalty Loss, ID 30 Unresolved Penalty & Tie-Breaker', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];
    p0.vp = 10;
    p0.greenCards = [
      { id: 6, tapped: false, tucked: {} }, // มลพิษ
      { id: 7, tapped: false, tucked: {} }, // มลพิษ
      { id: 28, tapped: false, tucked: { oil: 2 } }, // โลจิสติกส์
      { id: 3, tapped: false, tucked: {} }, // โลจิสติกส์
      { id: 32, tapped: false, tucked: { money: 1, tech: 1, oil: 1 } }, // การค้า (5 total -> floor(5/3)=1)
    ];
    p0.redCards = [30]; // Unresolved ID 30 -> -2 VP (2 solved pollution cards: ID 6, 7)

    // Bonus: ID 28 (2 logistics -> +1), ID 32 (5 total -> +1) = +2; Penalty = -2 -> Total = 10
    const scoreBefore = calculateScoreBreakdown(p0);
    expect(scoreBefore.endgameBonus).toBe(2);
    expect(scoreBefore.unresolvedPenalty).toBe(2);
    expect(scoreBefore.totalVp).toBe(10);

    // Untuck oil from ID 28 -> ID 28 bonus disappears immediately!
    state = untuckResource(state, 28, 'oil');
    const scoreAfterUntuck = calculateScoreBreakdown(state.players[0]);
    expect(scoreAfterUntuck.endgameBonus).toBe(1);
    expect(scoreAfterUntuck.totalVp).toBe(9);

    // Tie-breaker test: equal Total VP -> higher total skill levels wins
    state.players[1].vp = 9;
    state.players[1].redCards = [];
    state.players[1].greenCards = [];
    state.players[0].skills = { economy: 1, health: 0, tech: 0, community: 0 };
    state.players[1].skills = { economy: 2, health: 1, tech: 0, community: 0 };
    const ranked = getRankedPlayers(state);
    expect(ranked[0].player.id).toBe('p2');
    expect(ranked[0].rank).toBe(1);
    expect(ranked[1].rank).toBe(2);
  });

  it('Extra Edge Cases: Economy Lv.3 substitution, ID 20 Next-Turn Shield, ID 29 Exchange +1, ID 14 Tech block, End-of-Turn Discard stacking (ID 15 + ID 27)', () => {
    let state = fastForwardSetup(2);
    const p0 = state.players[0];

    // Economy Lv.3: pay 1 money instead of 2 basic resources
    p0.skills.economy = 3;
    p0.redCards = [2]; // cost: H2 M2
    p0.res = { water: 0, electric: 0, human: 2, material: 0, oil: 0, tech: 0, money: 1 };
    const plan = findOptimalPayment(p0, 2);
    expect(plan).not.toBeNull();
    expect(plan!.pay.human).toBe(2);
    expect(plan!.pay.money).toBe(1);
    expect(plan!.moneySubstitutedBasics).toBe(2);

    // ID 29 without Economy Lv.3 -> Central Exchange costs 5 basics
    p0.skills.economy = 0;
    p0.redCards = [29, 14];
    expect(getCentralExchangeBasicCost(p0)).toBe(5);
    // ID 14 blocks upgrading tech
    p0.skillPt = 5;
    expect(canUpgradeSkill(state, 0, 'tech').allowed).toBe(false);
    expect(canUpgradeSkill(state, 0, 'economy').allowed).toBe(true);

    // ID 20 Next-Turn Shield
    p0.greenCards = [{ id: 20, tapped: false, tucked: {} }];
    state = startTurn(state);
    state = tapGreenCard(state, 20, { shieldCardId: 29 });
    expect(state.players[0].nextTurnShielded).toContain(29);
    // Next turn: ID 29 is shielded -> central exchange back to 4 basics!
    state = startTurn(state);
    expect(state.players[0].activeShielded).toContain(29);
    expect(getCentralExchangeBasicCost(state.players[0])).toBe(4);

    // End-of-turn discard stacking: ID 15 (2) + ID 27 (2) = 4 basics
    state.players[0].redCards = [15, 27];
    state.players[0].res = { water: 2, electric: 2, human: 1, material: 0, oil: 0, tech: 0, money: 0 };
    state = beginEndPhase(state);
    expect(state.turn.endPhaseStep).toBe('discard');
    state = submitEndPhaseDiscard(state, { water: 2, electric: 2 });
    expect(state.turn.endPhaseStep).toBe('refill'); // has 2 red cards, needs 3
  });

  it('AI Bot Simulation: 2 AI bots can complete setup and play turns cleanly without throwing', () => {
    let state = createGameState(
      [
        { name: 'Bot Alpha', isBot: true },
        { name: 'Bot Beta', isBot: true },
      ],
      { rng: makeDeterministicRng(99) }
    );

    let steps = 0;
    while (state.status !== 'ended' && steps < 400) {
      state = runBotStep(state);
      steps++;
    }
    expect(state.turnNumber).toBeGreaterThanOrEqual(5);
    expect(
      state.players[0].greenCards.length + state.players[1].greenCards.length
    ).toBeGreaterThan(0);
  });
});
