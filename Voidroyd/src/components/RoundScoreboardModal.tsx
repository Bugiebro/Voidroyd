import React from 'react';
import { Trophy, RotateCcw, ArrowRight, LogOut, Skull, Swords } from 'lucide-react';
import type { GameState } from '../game/types.ts';
import { CHARACTER_STATS } from '../game/constants.ts';
import { countRune, RUNES } from '../game/runes.ts';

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#05060A]/85 p-4">
      <div className="retro-panel w-full max-w-3xl overflow-hidden">
        <div className="px-6 py-4 border-b-2 border-[#2C354D] flex items-center justify-between gap-4 bg-[#1B2133]">
          <div>
            <p className="text-xs font-bold text-[#FFB000]">
              {isMatchOver ? 'MATCH COMPLETE' : `ROUND ${state.round} COMPLETE`}
            </p>
            <h2 className="text-2xl font-bold text-[#F4F1DE]">
              {winner
                ? isMatchOver
                  ? `${winner.name} Wins`
                  : `${winner.name} Wins Round ${state.round}`
                : 'Round Draw'}
            </h2>
          </div>

          {!isMatchOver ? (
            <div className="text-right">
              <p className="text-xs text-slate-400">Next round in</p>
              <p className="text-xl font-bold font-mono-nums text-[#FFB000]">
                {Math.max(0, Math.ceil(state.phaseTimer))}s
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#FFB000] font-bold text-xs">
              <Trophy className="w-5 h-5" />
              <span>First to {state.targetWins}</span>
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#2C354D] text-xs text-slate-400">
                  <th className="py-2 pr-3 font-bold">Fighter</th>
                  <th className="py-2 px-3 font-bold text-center">Rounds</th>
                  <th className="py-2 px-3 font-bold text-center">
                    <span className="inline-flex items-center gap-1">
                      <Swords className="w-3.5 h-3.5" />
                      Kills
                    </span>
                  </th>
                  <th className="py-2 px-3 font-bold text-center">
                    <span className="inline-flex items-center gap-1">
                      <Skull className="w-3.5 h-3.5" />
                      Deaths
                    </span>
                  </th>
                  <th className="py-2 px-3 font-bold text-right">Dmg</th>
                  <th className="py-2 pl-3 font-bold">Runes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638] text-xs">
                {sortedPlayers.map((p) => {
                  const isMe = p.id === localPlayerId;
                  const char = CHARACTER_STATS[p.character];
                  return (
                    <tr
                      key={p.id}
                      className={isMe ? 'bg-[#FFB000]/10' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 border border-black shrink-0"
                            style={{ backgroundColor: p.accentColor }}
                          />
                          <div>
                            <div className="font-bold text-[#F4F1DE]">
                              {p.name} {isMe ? '(You)' : ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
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
                              className={`w-2.5 h-2.5 border ${
                                idx < p.roundWins
                                  ? 'bg-[#FFB000] border-[#FFE8A3]'
                                  : 'bg-[#0B0D14] border-[#2C354D]'
                              }`}
                            />
                          ))}
                          <span className="ml-1.5 font-mono-nums text-slate-300">
                            {p.roundWins}/{state.targetWins}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center font-mono-nums font-bold text-[#00E676]">
                        {p.kills}
                        {!isMatchOver && p.roundKills > 0 ? (
                          <span className="text-[11px] text-emerald-300/75 ml-1">
                            (+{p.roundKills})
                          </span>
                        ) : null}
                      </td>

                      <td className="py-3 px-3 text-center font-mono-nums font-bold text-[#FF3D5A]">
                        {p.deaths}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-nums text-slate-300">
                        {p.damageDealt}
                      </td>

                      <td className="py-3 pl-3">
                        {p.runes.length === 0 ? (
                          <span className="text-slate-500">None</span>
                        ) : (
                          <div className="flex flex-wrap gap-x-2 gap-y-1">
                            {Array.from(new Set(p.runes)).map((rId) => {
                              const stackCount = countRune(p.runes, rId);
                              return (
                                <span
                                  key={rId}
                                  style={{ color: RUNES[rId].color }}
                                  className="font-bold"
                                >
                                  {RUNES[rId].name}
                                  {stackCount > 1 ? ` x${stackCount}` : ''}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 pt-4 border-t-2 border-[#2C354D] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              {isMatchOver
                ? 'Match stats recorded.'
                : 'Unlocked Runes carry over to the next round.'}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={onExit}
                className="retro-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#232B42] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Main Menu
              </button>

              {!isMatchOver && isHost && onNextRound && (
                <button
                  onClick={onNextRound}
                  className="retro-btn inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next Round
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {isMatchOver && isHost && onRematch && (
                <button
                  onClick={onRematch}
                  className="retro-btn inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] whitespace-nowrap shrink-0 cursor-pointer"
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
