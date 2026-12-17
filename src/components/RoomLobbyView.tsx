import React, { useState } from 'react';
import { Copy, Check, Play, LogOut, Bot, Users } from 'lucide-react';
import type { CharacterId } from '../game/types.ts';
import { CHARACTER_CARDS } from '../data/characters.ts';
import { CHARACTER_STATS } from '../game/constants.ts';

export interface LobbyMemberInfo {
  id: string;
  name: string;
  character: CharacterId;
  ready: boolean;
  connected: boolean;
}

interface RoomLobbyViewProps {
  roomCode: string;
  hostId: string;
  localPlayerId: string;
  botCount: number;
  members: LobbyMemberInfo[];
  selectedCharacter: CharacterId;
  error: string | null;
  onSelectCharacter: (char: CharacterId) => void;
  onSetBotCount: (count: number) => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export const RoomLobbyView: React.FC<RoomLobbyViewProps> = ({
  roomCode,
  hostId,
  localPlayerId,
  botCount,
  members,
  selectedCharacter,
  error,
  onSelectCharacter,
  onSetBotCount,
  onToggleReady,
  onStartMatch,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = hostId === localPlayerId;
  const me = members.find((m) => m.id === localPlayerId);
  const totalFighters = members.length + botCount;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1221] text-slate-100 py-8 px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="bg-[#111B30] border border-white/10 rounded-xl p-6 flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-400">5-Digit Room Code</p>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-4xl font-extrabold font-mono-nums tracking-wider text-amber-400">
                {roomCode}
              </span>
              <button
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#162138] hover:bg-[#1E2D4A] border border-white/10 rounded-lg cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              Share this 5-digit code with friends so they can join from the main menu.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onLeave}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-300 bg-[#162138] hover:bg-rose-950/60 border border-white/10 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Leave Room
            </button>

            {isHost ? (
              <button
                onClick={onStartMatch}
                disabled={totalFighters < 2}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                Start Match ({totalFighters} Fighters)
              </button>
            ) : (
              <button
                onClick={onToggleReady}
                className={`px-5 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                  me?.ready
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                {me?.ready ? 'Ready' : 'Mark Ready'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-rose-950/60 border border-rose-500/30 text-rose-200 text-sm px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Fighters in Room */}
          <div className="lg:col-span-5 bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                Room Roster
              </h2>
              <span className="text-xs font-mono-nums text-slate-400">
                {members.length}/4 Humans
              </span>
            </div>

            <div className="space-y-2.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between bg-[#162138] border border-white/5 rounded-lg px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-100">
                      {m.name} {m.id === localPlayerId ? '(You)' : ''}
                    </div>
                    <div className="text-xs text-slate-400">
                      {CHARACTER_STATS[m.character].name}
                      {m.id === hostId ? ' · Host' : ''}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      m.id === hostId || m.ready ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {m.id === hostId ? 'Host' : m.ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              ))}
            </div>

            {/* AI Bots Toggle for PvPvE */}
            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-cyan-400" />
                  Fill Empty Slots with AI Bots
                </span>
                <span className="text-xs font-mono-nums text-slate-400">{botCount} Bots</span>
              </div>
              {isHost ? (
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0B1221] rounded-lg">
                  {[0, 1, 2, 3].map((n) => (
                    <button
                      key={n}
                      onClick={() => onSetBotCount(n)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        botCount === n
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {n} {n === 1 ? 'Bot' : 'Bots'}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Host controls bot slots.</p>
              )}
            </div>
          </div>

          {/* Class Selection */}
          <div className="lg:col-span-7 bg-[#111B30] border border-white/10 rounded-xl p-5">
            <h2 className="text-base font-bold text-slate-100 mb-3">Choose Your Fighter</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CHARACTER_CARDS.map((c) => {
                const selected = c.id === selectedCharacter;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelectCharacter(c.id)}
                    className={`text-left rounded-xl p-3 border transition-colors cursor-pointer flex items-start gap-3 ${
                      selected
                        ? 'bg-[#1A2844] border-amber-400'
                        : 'bg-[#162138] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <img
                      src={c.portraitUrl}
                      alt={c.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover shrink-0 bg-slate-800"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-100">{c.name}</div>
                      <div className="text-xs text-amber-400 font-medium">{c.abilityName}</div>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{c.passiveDesc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
