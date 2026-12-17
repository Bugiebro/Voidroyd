import React from 'react';
import { RefreshCw, Trophy, LogIn } from 'lucide-react';
import type { LeaderboardRecord } from '../lib/firebase.ts';
import { CHARACTER_STATS } from '../game/constants.ts';

interface LeaderboardSectionProps {
  records: LeaderboardRecord[];
  localRecord: LeaderboardRecord | null;
  loading: boolean;
  error: string | null;
  signedInUid: string | null;
  onRefresh: () => void;
  onSignIn: () => void;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  records,
  localRecord,
  loading,
  error,
  signedInUid,
  onRefresh,
  onSignIn,
}) => {
  return (
    <section id="leaderboard" className="max-w-[1200px] mx-auto px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-50 tracking-tight">Global Leaderboard</h2>
          <p className="text-sm text-slate-400 mt-1">
            Top arena champions ranked by 5-round match victories and knockouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!signedInUid && (
            <button
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In to Rank Globally
            </button>
          )}
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#162138] hover:bg-[#1E2D4A] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {localRecord && !signedInUid && (
        <div className="mb-5 bg-[#162138] border border-white/10 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div>
            <span className="text-slate-400">Your Local Session Record · </span>
            <span className="font-semibold text-slate-100">{localRecord.displayName}</span>
            <span className="text-slate-400"> · {CHARACTER_STATS[localRecord.favoriteClass].name}</span>
          </div>
          <div className="flex items-center gap-5 font-mono-nums text-xs">
            <span className="text-amber-400 font-semibold">{localRecord.matchesWon} Wins</span>
            <span className="text-slate-300">{localRecord.roundsWon} Rounds</span>
            <span className="text-emerald-400">{localRecord.kills} Kills</span>
            <span className="text-rose-400">{localRecord.deaths} Deaths</span>
          </div>
        </div>
      )}

      <div className="bg-[#111B30] border border-white/10 rounded-xl overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-rose-300">
            Could not load global leaderboard: {error}
          </div>
        ) : loading && records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading leaderboard...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center">
            <Trophy className="w-7 h-7 text-amber-400/70 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-200">No ranked matches recorded yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Sign in with Google and complete a 5-round match to claim the top spot.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#162138] text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium w-16">Rank</th>
                  <th className="py-3 px-4 font-medium">Player</th>
                  <th className="py-3 px-4 font-medium">Main Class</th>
                  <th className="py-3 px-4 font-medium text-right">Matches Won</th>
                  <th className="py-3 px-4 font-medium text-right">Rounds Won</th>
                  <th className="py-3 px-4 font-medium text-right">Kills</th>
                  <th className="py-3 px-4 font-medium text-right">Deaths</th>
                  <th className="py-3 px-4 font-medium text-right">K/D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {records.map((rec, idx) => {
                  const kd = rec.deaths > 0 ? (rec.kills / rec.deaths).toFixed(2) : rec.kills.toFixed(2);
                  const isMe = signedInUid === rec.uid;
                  const char = CHARACTER_STATS[rec.favoriteClass] ?? CHARACTER_STATS.cleric;
                  return (
                    <tr key={rec.uid} className={isMe ? 'bg-amber-500/10' : 'hover:bg-white/[0.02]'}>
                      <td className="py-3 px-4 font-mono-nums font-bold text-slate-300">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-100">
                        {rec.displayName} {isMe ? '(You)' : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-300">{char.name}</td>
                      <td className="py-3 px-4 text-right font-mono-nums font-bold text-amber-400">
                        {rec.matchesWon}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-300">
                        {rec.roundsWon}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-emerald-400">
                        {rec.kills}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-rose-400">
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
    </section>
  );
};
