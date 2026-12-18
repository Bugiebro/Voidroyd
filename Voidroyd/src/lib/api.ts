import type { CharacterId } from '../game/types.ts';
import { getAuthHeaders } from '../user-login/authClient.ts';

export interface LeaderboardRecord {
  username: string;
  favoriteClass: CharacterId;
  matchesWon: number;
  matchesPlayed: number;
  roundsWon: number;
  kills: number;
  deaths: number;
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardRecord[]> {
  const res = await fetch('/api/leaderboard');
  const data = (await res.json()) as { entries?: LeaderboardRecord[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load leaderboard.');
  }
  return data.entries ?? [];
}

export async function recordMatchStatsToServer(stats: {
  favoriteClass: CharacterId;
  wonMatch: boolean;
  roundsWon: number;
  kills: number;
  deaths: number;
}): Promise<void> {
  const headers = getAuthHeaders();
  if (!headers) return;
  const res = await fetch('/api/leaderboard/record', {
    method: 'POST',
    headers,
    body: JSON.stringify(stats),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to submit leaderboard stats.');
  }
}

const LOCAL_STATS_KEY = 'voidroyd_local_stats_v1';

export function saveLocalMatchStats(stats: {
  username: string;
  favoriteClass: CharacterId;
  wonMatch: boolean;
  roundsWon: number;
  kills: number;
  deaths: number;
}): LeaderboardRecord {
  const existing = loadLocalMatchStats();
  const next: LeaderboardRecord = {
    username: stats.username.trim().slice(0, 18) || 'VoidRunner',
    favoriteClass: stats.favoriteClass,
    matchesWon: (existing?.matchesWon ?? 0) + (stats.wonMatch ? 1 : 0),
    matchesPlayed: (existing?.matchesPlayed ?? 0) + 1,
    roundsWon: (existing?.roundsWon ?? 0) + Math.max(0, Math.floor(stats.roundsWon)),
    kills: (existing?.kills ?? 0) + Math.max(0, Math.floor(stats.kills)),
    deaths: (existing?.deaths ?? 0) + Math.max(0, Math.floor(stats.deaths)),
  };
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadLocalMatchStats(): LeaderboardRecord | null {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LeaderboardRecord;
  } catch {
    return null;
  }
}
