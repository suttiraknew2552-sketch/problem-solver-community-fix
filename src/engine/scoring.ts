import { ADVANCED_RESOURCES, BASIC_RESOURCES, getCard } from './cards';
import {
  Category,
  EndgameScoreBreakdown,
  GameState,
  PlayerState,
  ResourceKey,
} from './types';

export function isCardFueled(player: PlayerState, cardId: number): boolean {
  const inst = player.greenCards.find((g) => g.id === cardId);
  if (!inst) return false;
  const def = getCard(cardId);
  if (!def.tuckReq) return true;
  for (const [res, reqQty] of Object.entries(def.tuckReq) as [
    ResourceKey,
    number,
  ][]) {
    if ((inst.tucked[res] ?? 0) < reqQty) return false;
  }
  return true;
}

export function countSolvedByCategory(
  player: PlayerState,
  category: Category
): number {
  return player.greenCards.filter((g) => getCard(g.id).category === category)
    .length;
}

export function calculateScoreBreakdown(
  player: PlayerState
): EndgameScoreBreakdown {
  const bonusDetails: Array<{ cardId: number; label: string; vp: number }> = [];

  // ID 26: +floor(solved('สุขภาพ') / 2)
  if (player.greenCards.some((g) => g.id === 26)) {
    const vp = Math.floor(countSolvedByCategory(player, 'สุขภาพ') / 2);
    bonusDetails.push({
      cardId: 26,
      label: 'ศูนย์วิจัยวัคซีน (สุขภาพ/2)',
      vp,
    });
  }

  // ID 28 (fueled oil x2): +floor(solved('โลจิสติกส์') / 2)
  if (isCardFueled(player, 28)) {
    const vp = Math.floor(countSolvedByCategory(player, 'โลจิสติกส์') / 2);
    bonusDetails.push({
      cardId: 28,
      label: 'รถไฟฟ้าเชื่อมชุมชน (โลจิสติกส์/2)',
      vp,
    });
  }

  // ID 29 (fueled money x2): +floor(solved('การค้า') / 2)
  if (isCardFueled(player, 29)) {
    const vp = Math.floor(countSolvedByCategory(player, 'การค้า') / 2);
    bonusDetails.push({
      cardId: 29,
      label: 'ย่านนวัตกรรมการค้า (การค้า/2)',
      vp,
    });
  }

  // ID 30 (fueled money1 tech1 oil1): +floor(solved('มลพิษ') / 2)
  if (isCardFueled(player, 30)) {
    const vp = Math.floor(countSolvedByCategory(player, 'มลพิษ') / 2);
    bonusDetails.push({
      cardId: 30,
      label: 'เมืองพลังงานสะอาด (มลพิษ/2)',
      vp,
    });
  }

  // ID 32 (fueled money1 tech1 oil1): +floor(solved(all) / 3)
  if (isCardFueled(player, 32)) {
    const vp = Math.floor(player.greenCards.length / 3);
    bonusDetails.push({
      cardId: 32,
      label: 'เมืองแห่งความเสมอภาค (ทั้งหมด/3)',
      vp,
    });
  }

  const endgameBonus = bonusDetails.reduce((acc, b) => acc + b.vp, 0);

  // Unresolved Penalty: if ID 30 is still in redCards at endgame -> -solved('มลพิษ')
  const unresolvedPenalty = player.redCards.includes(30)
    ? countSolvedByCategory(player, 'มลพิษ')
    : 0;

  const totalVp = Math.max(0, player.vp + endgameBonus - unresolvedPenalty);

  const totalSkillLevels =
    player.skills.economy +
    player.skills.health +
    player.skills.tech +
    player.skills.community;

  const remainingAdvanced = ADVANCED_RESOURCES.reduce(
    (sum, k) => sum + (player.res[k] ?? 0),
    0
  );
  const remainingBasic = BASIC_RESOURCES.reduce(
    (sum, k) => sum + (player.res[k] ?? 0),
    0
  );

  return {
    playerId: player.id,
    baseVp: player.vp,
    endgameBonus,
    bonusDetails,
    unresolvedPenalty,
    totalVp,
    totalSkillLevels,
    remainingAdvanced,
    remainingBasic,
  };
}

export function compareScoreBreakdowns(
  a: EndgameScoreBreakdown,
  b: EndgameScoreBreakdown
): number {
  if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
  if (b.totalSkillLevels !== a.totalSkillLevels)
    return b.totalSkillLevels - a.totalSkillLevels;
  if (b.remainingAdvanced !== a.remainingAdvanced)
    return b.remainingAdvanced - a.remainingAdvanced;
  if (b.remainingBasic !== a.remainingBasic)
    return b.remainingBasic - a.remainingBasic;
  return 0; // Shared victory
}

export interface RankedPlayer {
  rank: number;
  player: PlayerState;
  score: EndgameScoreBreakdown;
}

export function getRankedPlayers(state: GameState): RankedPlayer[] {
  const entries = state.players.map((player) => ({
    player,
    score: calculateScoreBreakdown(player),
  }));
  entries.sort((a, b) => compareScoreBreakdowns(a.score, b.score));

  const ranked: RankedPlayer[] = [];
  for (let i = 0; i < entries.length; i++) {
    const prev = ranked[i - 1];
    const isTie =
      prev && compareScoreBreakdowns(prev.score, entries[i].score) === 0;
    ranked.push({
      rank: isTie ? prev.rank : i + 1,
      player: entries[i].player,
      score: entries[i].score,
    });
  }
  return ranked;
}

export interface PlaytestAnalyticsSummary {
  totalTurns: number;
  playerCount: number;
  targetVp: number;
  winners: Array<{
    name: string;
    totalVp: number;
    topSkillTracks: string[];
    solvedCount: number;
  }>;
  cardSolveCounts: Record<number, number>;
  mostSolvedCategory: Category | 'ไม่มี';
  totalCardsSolved: number;
  unsolvedCardsInCity: number[];
}

export function buildPlaytestAnalytics(
  state: GameState
): PlaytestAnalyticsSummary {
  const ranked = getRankedPlayers(state);
  const topRank = ranked.filter((r) => r.rank === 1);

  const winners = topRank.map((r) => {
    const skillEntries = Object.entries(r.player.skills) as [string, number][];
    const maxLv = Math.max(...skillEntries.map(([, v]) => v));
    const topSkillTracks =
      maxLv > 0
        ? skillEntries.filter(([, v]) => v === maxLv).map(([k]) => k)
        : [];
    return {
      name: r.player.name,
      totalVp: r.score.totalVp,
      topSkillTracks,
      solvedCount: r.player.greenCards.length,
    };
  });

  const cardSolveCounts: Record<number, number> = {};
  const catCounts: Partial<Record<Category, number>> = {};
  let totalCardsSolved = 0;
  for (const p of state.players) {
    for (const g of p.greenCards) {
      cardSolveCounts[g.id] = (cardSolveCounts[g.id] ?? 0) + 1;
      const cat = getCard(g.id).category;
      catCounts[cat] = (catCounts[cat] ?? 0) + 1;
      totalCardsSolved++;
    }
  }

  let mostSolvedCategory: Category | 'ไม่มี' = 'ไม่มี';
  let maxCatCount = 0;
  for (const [cat, count] of Object.entries(catCounts) as [
    Category,
    number,
  ][]) {
    if (count > maxCatCount) {
      maxCatCount = count;
      mostSolvedCategory = cat;
    }
  }

  const unsolvedCardsInCity = state.players.flatMap((p) => p.redCards);

  return {
    totalTurns: state.turnNumber,
    playerCount: state.players.length,
    targetVp: state.targetVp,
    winners,
    cardSolveCounts,
    mostSolvedCategory,
    totalCardsSolved,
    unsolvedCardsInCity,
  };
}
