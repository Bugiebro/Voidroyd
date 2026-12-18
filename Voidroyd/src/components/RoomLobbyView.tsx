import React, { useState } from 'react';
import { Copy, Check, Play, LogOut, Bot, Users } from 'lucide-react';
import type { CharacterId } from '../game/types.ts';
import { CHARACTER_CARDS } from '../data/characters.ts';
import { CHARACTER_STATS } from '../game/constants.ts';
import { RetroCharacterSprite } from './RetroSprites.tsx';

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
    <div className="min-h-screen bg-[#0B0D14] text-[#F4F1DE] py-8 px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="retro-panel p-6 flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-bold text-slate-400">5-DIGIT ROOM CODE</p>
            <div className="flex items-center gap-3 mt-1">
              <span className="font-display text-4xl font-bold tracking-wider text-[#FFB000]">
                {roomCode}
              </span>
              <button
                onClick={copyCode}
                className="retro-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#232B42] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#00E676]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onLeave}
              className="retro-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#FF3D5A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Leave Room
            </button>

            {isHost ? (
              <button
                onClick={onStartMatch}
                disabled={totalFighters < 2}
                className="retro-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                Start Match ({totalFighters})
              </button>
            ) : (
              <button
                onClick={onToggleReady}
                className={`retro-btn px-5 py-2.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  me?.ready
                    ? 'bg-[#00E676] text-[#0B0D14]'
                    : 'bg-[#FFB000] text-[#0B0D14]'
                }`}
              >
                {me?.ready ? 'Ready' : 'Mark Ready'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 bg-[#2A0E16] border-2 border-[#FF3D5A] text-xs text-[#FF99A8]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 retro-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#F4F1DE] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FFB000]" />
                ROOM ROSTER
              </h2>
              <span className="text-xs font-mono-nums text-slate-400">
                {members.length}/4 Humans
              </span>
            </div>

            <div className="space-y-2.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between bg-[#0B0D14] border-2 border-[#2C354D] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <RetroCharacterSprite character={m.character} size={32} />
                    <div>
                      <div className="text-xs font-bold text-[#F4F1DE]">
                        {m.name} {m.id === localPlayerId ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {CHARACTER_STATS[m.character].name}
                        {m.id === hostId ? ' · Host' : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold ${
                      m.id === hostId || m.ready ? 'text-[#00E676]' : 'text-slate-400'
                    }`}
                  >
                    {m.id === hostId ? 'Host' : m.ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t-2 border-[#2C354D]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-[#00E5FF]" />
                  AI Bots
                </span>
                <span className="text-xs font-mono-nums text-slate-400">{botCount} Bots</span>
              </div>
              {isHost ? (
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0B0D14] border-2 border-[#2C354D]">
                  {[0, 1, 2, 3].map((n) => (
                    <button
                      key={n}
                      onClick={() => onSetBotCount(n)}
                      className={`py-1.5 text-xs font-bold cursor-pointer ${
                        botCount === n
                          ? 'bg-[#FFB000] text-[#0B0D14]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Host controls bot count.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 retro-panel p-5">
            <h2 className="text-sm font-bold text-[#F4F1DE] mb-3">SELECT CLASS</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CHARACTER_CARDS.map((c) => {
                const selected = c.id === selectedCharacter;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelectCharacter(c.id)}
                    className={`text-left p-3 border-2 transition-colors cursor-pointer flex items-center gap-3 ${
                      selected
                        ? 'bg-[#1D253B] border-[#FFB000]'
                        : 'bg-[#0B0D14] border-[#2C354D] hover:border-slate-500'
                    }`}
                  >
                    <div className="w-14 h-14 bg-[#141824] border border-[#2C354D] flex items-center justify-center shrink-0">
                      <RetroCharacterSprite character={c.id} size={46} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#F4F1DE]">{c.name}</div>
                      <div className="text-[11px] text-[#FFB000] font-bold">{c.abilityName}</div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{c.passiveDesc}</p>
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
