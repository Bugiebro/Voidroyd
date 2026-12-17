import React from 'react';
import { Trophy, RotateCcw, ArrowRight, LogOut, Skull, Swords } from 'lucide-react';
import type { GameState } from '../game/types.ts';
import { CHARACTER_STATS } from '../game/constants.ts';
import { RUNES } from '../game/runes.ts';

interface RoundScoreboardModalProps {
  state: GameState;
  localPlayerId: string;
  isHost: boolean;
  onNextRound?: () => void;
  onRematch?: () => void;
  onExit: () => void;
}

export const RoundScoreboardModal: React.FC<RoundScoreboardModalProps> = ({
  state,
  localPlayerId,
  isHost,
  onNextRound,
  onRematch,
  onExit,
}) => {
  const isMatchOver = state.phase === 'MATCH_OVER';
  const winnerId = isMatchOver ? state.matchWinnerId : state.lastRoundWinnerId;
  const winner = state.players.find((p) => p.id === winnerId) ?? null;

  const sortedPlayers = [...state.players].sort((a, b) => {
    if (b.roundWins !== a.roundWins) return b.roundWins - a.roundWins;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.deaths - b.deaths;
  });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060B16]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-[#111B30] border border-white/10 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-4 bg-[#16233E]">
          <div>
            <p className="text-xs font-medium text-amber-400">
              {isMatchOver ? 'Match Complete' : `Round ${state.round} Complete`}
            </p>
            <h2 className="text-2xl font-bold text-slate-50 tracking-tight">
              {winner
                ? isMatchOver
                  ? `${winner.name} Wins the Match`
                  : `${winner.name} Wins Round ${state.round}`
                : 'Round Draw'}
            </h2>
          </div>

          {!isMatchOver && (
            <div className="text-right">
              <p className="text-xs text-slate-400">Next round in</p>
              <p className="text-xl font-bold font-mono-nums text-amber-400">
                {Math.max(0, Math.ceil(state.phaseTimer))}s
              </p>
            </div>
          )}
          {isMatchOver && (
            <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
              <Trophy className="w-5 h-5" />
              <span>First to {state.targetWins} Rounds</span>
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Fighter</th>
                  <th className="py-2.5 px-3 font-medium text-center">Rounds</th>
                  <th className="py-2.5 px-3 font-medium text-center">
                    <span className="inline-flex items-center gap-1">
                      <Swords className="w-3.5 h-3.5" />
                      Kills
                    </span>
                  </th>
                  <th className="py-2.5 px-3 font-medium text-center">
                    <span className="inline-flex items-center gap-1">
                      <Skull className="w-3.5 h-3.5" />
                      Deaths
                    </span>
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">Damage</th>
                  <th className="py-2.5 pl-3 font-medium">Carry-Over Runes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {sortedPlayers.map((p) => {
                  const isMe = p.id === localPlayerId;
                  const char = CHARACTER_STATS[p.character];
                  return (
                    <tr
                      key={p.id}
                      className={isMe ? 'bg-amber-500/8' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: p.accentColor }}
                          />
                          <div>
                            <div className="font-semibold text-slate-100">
                              {p.name} {isMe ? '(You)' : ''}
                            </div>
                            <div className="text-xs text-slate-400">
                              {char.name} {p.isBot ? '· Bot' : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          {Array.from({ length: state.targetWins }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`w-2.5 h-2.5 rounded-xs border ${
                                idx < p.roundWins
                                  ? 'bg-amber-400 border-amber-300'
                                  : 'bg-slate-800 border-slate-600'
                              }`}
                            />
                          ))}
                          <span className="ml-1.5 font-mono-nums text-xs text-slate-300">
                            {p.roundWins}/{state.targetWins}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center font-mono-nums font-semibold text-emerald-400">
                        {p.kills}
                        {!isMatchOver && p.roundKills > 0 ? (
                          <span className="text-xs text-emerald-300/75 ml-1">
                            (+{p.roundKills})
                          </span>
                        ) : null}
                      </td>

                      <td className="py-3 px-3 text-center font-mono-nums font-semibold text-rose-400">
                        {p.deaths}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-nums text-slate-300">
                        {p.damageDealt}
                      </td>

                      <td className="py-3 pl-3">
                        {p.runes.length === 0 ? (
                          <span className="text-xs text-slate-500">None yet</span>
                        ) : (
                          <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-slate-300">
                            {p.runes.map((rId, idx) => (
                              <span
                                key={`${rId}_${idx}`}
                                style={{ color: RUNES[rId].color }}
                                className="font-medium"
                              >
                                {RUNES[rId].name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              {isMatchOver
                ? 'Match stats have been recorded.'
                : 'All collected Runes carry over into the next round.'}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={onExit}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Main Menu
              </button>

              {!isMatchOver && isHost && onNextRound && (
                <button
                  onClick={onNextRound}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next Round
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {isMatchOver && isHost && onRematch && (
                <button
                  onClick={onRematch}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
