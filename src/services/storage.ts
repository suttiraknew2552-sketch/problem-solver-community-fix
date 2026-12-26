import { GameState } from '../engine/types';
import { PlaytestAnalyticsSummary } from '../engine/scoring';

const LOCAL_SAVE_KEY = 'pscf_local_save_v1';
const ONLINE_SESSION_KEY = 'pscf_online_session_v1';

export interface OnlineSession {
  roomCode: string;
  playerId: string;
  playerName: string;
}

export function saveLocalGame(state: GameState): void {
  try {
    if (state.mode !== 'local') return;
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalGame(): GameState | null {
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !parsed.players || !parsed.status) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalGame(): void {
  try {
    localStorage.removeItem(LOCAL_SAVE_KEY);
  } catch {
    // ignore
  }
}

export function saveOnlineSession(session: OnlineSession): void {
  try {
    localStorage.setItem(ONLINE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function loadOnlineSession(): OnlineSession | null {
  try {
    const raw = localStorage.getItem(ONLINE_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OnlineSession;
  } catch {
    return null;
  }
}

export function clearOnlineSession(): void {
  try {
    localStorage.removeItem(ONLINE_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function downloadAnalyticsJson(
  state: GameState,
  analytics: PlaytestAnalyticsSummary
): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    analytics,
    finalPlayers: state.players,
    solvedHistory: state.solvedHistory,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `problem-solver-playtest-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadAnalyticsCsv(
  analytics: PlaytestAnalyticsSummary
): void {
  const rows = [
    ['Metric', 'Value'],
    ['Total Turns', String(analytics.totalTurns)],
    ['Players', String(analytics.playerCount)],
    ['Target VP', String(analytics.targetVp)],
    ['Total Cards Solved', String(analytics.totalCardsSolved)],
    ['Most Solved Category', analytics.mostSolvedCategory],
    [
      'Winners',
      analytics.winners
        .map((w) => `${w.name} (${w.totalVp} VP, ${w.topSkillTracks.join('+') || 'None'})`)
        .join(' | '),
    ],
    ['Unsolved Cards Remaining', analytics.unsolvedCardsInCity.join(' ')],
  ];
  const csv = rows
    .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `problem-solver-playtest-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
