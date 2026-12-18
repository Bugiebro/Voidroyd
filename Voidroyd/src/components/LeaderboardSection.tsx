import React from 'react';
import { RefreshCw, Trophy, LogIn } from 'lucide-react';
import type { LeaderboardRecord } from '../lib/api.ts';
import { CHARACTER_STATS } from '../game/constants.ts';

interface LeaderboardSectionProps {
  records: LeaderboardRecord[];
  localRecord: LeaderboardRecord | null;
  loading: boolean;
  error: string | null;
  currentUsername: string | null;
  onRefresh: () => void;
  onOpenAuth: () => void;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  records,
  localRecord,
  loading,
  error,
  currentUsername,
  onRefresh,
  onOpenAuth,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#F4F1DE]">LEADERBOARD</h2>
          <p className="text-xs text-slate-400 mt-1">
            Ranked by 5-round match wins, round wins, and knockouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!currentUsername && (
            <button
              onClick={onOpenAuth}
              className="retro-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Login to Save Rank
            </button>
          )}
          <button
            onClick={onRefresh}
            disabled={loading}
            className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#232B42] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {localRecord && !currentUsername && (
        <div className="retro-panel px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <span className="text-slate-400">Local Record · </span>
            <span className="font-bold text-[#F4F1DE]">{localRecord.username}</span>
            <span className="text-slate-400"> · {CHARACTER_STATS[localRecord.favoriteClass].name}</span>
          </div>
          <div className="flex items-center gap-4 font-mono-nums">
            <span className="text-[#FFB000] font-bold">{localRecord.matchesWon} Wins</span>
            <span className="text-slate-300">{localRecord.roundsWon} Rounds</span>
            <span className="text-[#00E676]">{localRecord.kills} Kills</span>
            <span className="text-[#FF3D5A]">{localRecord.deaths} Deaths</span>
          </div>
        </div>
      )}

      <div className="retro-panel overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-xs text-[#FF99A8]">{error}</div>
        ) : loading && records.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading rankings...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center">
            <Trophy className="w-7 h-7 text-[#FFB000] mx-auto mb-2" />
            <p className="text-sm font-bold text-[#F4F1DE]">No ranked matches recorded yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Login with a username & password and finish a 5-round match to claim #1.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#2C354D] bg-[#1B2133] text-xs text-slate-300">
                  <th className="py-3 px-4 font-bold w-16">Rank</th>
                  <th className="py-3 px-4 font-bold">Player</th>
                  <th className="py-3 px-4 font-bold">Class</th>
                  <th className="py-3 px-4 font-bold text-right">Wins</th>
                  <th className="py-3 px-4 font-bold text-right">Rounds</th>
                  <th className="py-3 px-4 font-bold text-right">Kills</th>
                  <th className="py-3 px-4 font-bold text-right">Deaths</th>
                  <th className="py-3 px-4 font-bold text-right">K/D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638] text-xs">
                {records.map((rec, idx) => {
                  const kd =
                    rec.deaths > 0 ? (rec.kills / rec.deaths).toFixed(2) : rec.kills.toFixed(2);
                  const isMe =
                    currentUsername?.toLowerCase() === rec.username.toLowerCase();
                  const char = CHARACTER_STATS[rec.favoriteClass] ?? CHARACTER_STATS.cleric;
                  return (
                    <tr
                      key={rec.username}
                      className={isMe ? 'bg-[#FFB000]/10' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3 px-4 font-mono-nums font-bold text-[#FFB000]">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#F4F1DE]">
                        {rec.username} {isMe ? '(You)' : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-300">{char.name}</td>
                      <td className="py-3 px-4 text-right font-mono-nums font-bold text-[#FFB000]">
                        {rec.matchesWon}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-300">
                        {rec.roundsWon}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-[#00E676]">
                        {rec.kills}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-[#FF3D5A]">
                        {rec.deaths}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-300">{kd}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
