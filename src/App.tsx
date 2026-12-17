import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Users,
  Plus,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  Feather,
  Heart,
  BookOpen,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CharacterId, GameState, PlayerInput } from './game/types.ts';
import { CHARACTER_CARDS, HERO_BANNER_URL } from './data/characters.ts';
import { RUNE_LIST } from './game/runes.ts';
import { GameArena } from './components/GameArena.tsx';
import { LeaderboardSection } from './components/LeaderboardSection.tsx';
import { RoomLobbyView, type LobbyMemberInfo } from './components/RoomLobbyView.tsx';
import { TutorialGuide } from './components/TutorialGuide.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  fetchGlobalLeaderboard,
  loadLocalMatchStats,
  recordMatchStatsToCloud,
  saveLocalMatchStats,
  signInWithGoogle,
  signOutPlayer,
  subscribeAuth,
  type LeaderboardRecord,
} from './lib/firebase.ts';

type ScreenView = 'MENU' | 'LOBBY' | 'PLAYING_PVE' | 'PLAYING_PVP' | 'PLAYING_TUTORIAL';

function AppShell() {
  const [view, setView] = useState<ScreenView>('MENU');
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('skyforge_name') || 'Skyfighter';
    } catch {
      return 'Skyfighter';
    }
  });
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('cleric');
  const [soloBotCount, setSoloBotCount] = useState(2);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);

  // Firebase Auth & Leaderboard state
  const [user, setUser] = useState<User | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRecord[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [localRecord, setLocalRecord] = useState<LeaderboardRecord | null>(() => loadLocalMatchStats());

  // WebSocket Multiplayer state
  const wsRef = useRef<WebSocket | null>(null);
  const [netPlayerId, setNetPlayerId] = useState<string>('local_p1');
  const [roomCode, setRoomCode] = useState<string>('');
  const [hostId, setHostId] = useState<string>('');
  const [roomBotCount, setRoomBotCount] = useState<number>(0);
  const [lobbyMembers, setLobbyMembers] = useState<LobbyMemberInfo[]>([]);
  const [remoteGameState, setRemoteGameState] = useState<GameState | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError(null);
    try {
      const rows = await fetchGlobalLeaderboard();
      setLeaderboard(rows);
    } catch (err) {
      setLbError(err instanceof Error ? err.message : 'Unable to fetch leaderboard.');
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setUser(u);
      if (u?.displayName && playerName === 'Skyfighter') {
        setPlayerName(u.displayName.split(' ')[0].slice(0, 18));
      }
    });
    void loadLeaderboard();
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem('skyforge_name', val);
    } catch {
      // ignore
    }
  };

  const ensureSocket = useCallback((): Promise<WebSocket> => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return Promise.resolve(wsRef.current);
    }
    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error('Failed to connect to multiplayer server.'));

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (msg.type === 'welcome' && typeof msg.playerId === 'string') {
          setNetPlayerId(msg.playerId);
        } else if (msg.type === 'room_joined') {
          if (typeof msg.roomCode === 'string') setRoomCode(msg.roomCode);
          if (typeof msg.playerId === 'string') setNetPlayerId(msg.playerId);
          setRoomError(null);
          setView('LOBBY');
        } else if (msg.type === 'lobby_state') {
          if (typeof msg.roomCode === 'string') setRoomCode(msg.roomCode);
          if (typeof msg.hostId === 'string') setHostId(msg.hostId);
          if (typeof msg.botCount === 'number') setRoomBotCount(msg.botCount);
          if (Array.isArray(msg.members)) {
            setLobbyMembers(msg.members as LobbyMemberInfo[]);
          }
          if (msg.status === 'LOBBY') {
            setRemoteGameState(null);
            setView('LOBBY');
          }
        } else if (msg.type === 'game_state' && msg.state) {
          setRemoteGameState(msg.state as GameState);
          setView('PLAYING_PVP');
        } else if (msg.type === 'error' && typeof msg.message === 'string') {
          setRoomError(msg.message);
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const handleCreateRoom = async () => {
    setRoomError(null);
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'create_room',
          name: playerName,
          character: selectedCharacter,
          botCount: 0,
        })
      );
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Unable to create room.');
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomError(null);
    const cleaned = joinCodeInput.trim();
    if (!/^\d{5}$/.test(cleaned)) {
      setRoomError('Enter a 5-digit room code.');
      return;
    }
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'join_room',
          roomCode: cleaned,
          name: playerName,
          character: selectedCharacter,
        })
      );
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Unable to join room.');
    }
  };

  const sendWs = (payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleLeaveRoom = () => {
    sendWs({ type: 'leave_room' });
    setRoomCode('');
    setRemoteGameState(null);
    setView('MENU');
  };

  const handleMatchFinished = async (summary: {
    wonMatch: boolean;
    roundsWon: number;
    kills: number;
    deaths: number;
    character: CharacterId;
    name: string;
  }) => {
    const updatedLocal = saveLocalMatchStats({
      displayName: summary.name,
      favoriteClass: summary.character,
      wonMatch: summary.wonMatch,
      roundsWon: summary.roundsWon,
      kills: summary.kills,
      deaths: summary.deaths,
    });
    setLocalRecord(updatedLocal);

    if (user) {
      try {
        await recordMatchStatsToCloud({
          displayName: summary.name,
          favoriteClass: summary.character,
          wonMatch: summary.wonMatch,
          roundsWon: summary.roundsWon,
          kills: summary.kills,
          deaths: summary.deaths,
        });
        void loadLeaderboard();
      } catch {
        // handled inside firebase helper
      }
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch {
      // popup cancelled
    }
  };

  if (view === 'PLAYING_PVE') {
    return (
      <GameArena
        mode="pve"
        localPlayerId="solo_p1"
        playerName={playerName}
        selectedCharacter={selectedCharacter}
        botCount={soloBotCount}
        isHost={true}
        onMatchFinished={handleMatchFinished}
        onExit={() => setView('MENU')}
      />
    );
  }

  if (view === 'PLAYING_TUTORIAL') {
    return (
      <GameArena
        mode="tutorial"
        localPlayerId="tutorial_p1"
        playerName={playerName}
        selectedCharacter={selectedCharacter}
        botCount={0}
        isHost={true}
        onMatchFinished={() => {}}
        onExit={() => setView('MENU')}
      />
    );
  }

  if (view === 'PLAYING_PVP') {
    return (
      <GameArena
        mode="pvp"
        localPlayerId={netPlayerId}
        playerName={playerName}
        selectedCharacter={selectedCharacter}
        botCount={roomBotCount}
        initialRemoteState={remoteGameState}
        isHost={hostId === netPlayerId}
        onSendInput={(input: PlayerInput) =>
          sendWs({ type: 'player_input', input })
        }
        onHostNextRound={() => sendWs({ type: 'next_round' })}
        onHostRematch={() => sendWs({ type: 'rematch' })}
        onMatchFinished={handleMatchFinished}
        onExit={handleLeaveRoom}
      />
    );
  }

  if (view === 'LOBBY') {
    const me = lobbyMembers.find((m) => m.id === netPlayerId);
    return (
      <RoomLobbyView
        roomCode={roomCode}
        hostId={hostId}
        localPlayerId={netPlayerId}
        botCount={roomBotCount}
        members={lobbyMembers}
        selectedCharacter={selectedCharacter}
        error={roomError}
        onSelectCharacter={(char) => {
          setSelectedCharacter(char);
          sendWs({ type: 'update_lobby', character: char });
        }}
        onSetBotCount={(count) => sendWs({ type: 'update_lobby', botCount: count })}
        onToggleReady={() => sendWs({ type: 'update_lobby', ready: !me?.ready })}
        onStartMatch={() => sendWs({ type: 'start_match' })}
        onLeave={handleLeaveRoom}
      />
    );
  }

  const classIcon = (id: CharacterId) => {
    if (id === 'cleric') return <Heart className="w-4 h-4 text-amber-400" />;
    if (id === 'knight') return <Shield className="w-4 h-4 text-sky-400" />;
    if (id === 'merchant') return <Sparkles className="w-4 h-4 text-emerald-400" />;
    return <Feather className="w-4 h-4 text-rose-400" />;
  };

  return (
    <div className="min-h-screen bg-[#0B1221] text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-white/10 bg-[#0B1221]/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#play"
            className="text-xl font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            Skyforge Brawl
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#play" className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0">
              Play
            </a>
            <a href="#heroes" className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0">
              Heroes
            </a>
            <a href="#runes" className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0">
              Runes
            </a>
            <a href="#tutorial" className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0">
              Tutorial
            </a>
            <a href="#leaderboard" className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0">
              Leaderboard
            </a>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                onClick={() => void signOutPlayer()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-200 bg-[#162138] hover:bg-[#1E2D4A] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {user.displayName?.split(' ')[0] || 'Signed In'}
              </button>
            ) : (
              <button
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero & Play Launcher */}
      <section id="play" className="max-w-[1200px] mx-auto px-6 pt-10 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Play Setup */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div>
              <h1
                className="text-4xl sm:text-5xl font-extrabold text-slate-50 tracking-tight leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Build sky bridges, spin runes, knock foes into the void.
              </h1>
              <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-xl">
                Start on a tiny floating platform with building blocks. Bridge to outer islands,
                break crystal nodes for Shards, roll persistent Rune upgrades, and outlast the
                rising Void in a 5-round brawl.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>12 Base HP</span>
                <span aria-hidden="true">·</span>
                <span>Destructible Platforms</span>
                <span aria-hidden="true">·</span>
                <span>Void Rises at 15s</span>
                <span aria-hidden="true">·</span>
                <span>First to 5 Rounds</span>
              </div>
            </div>

            <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-5">
              {/* Callsign & Selected Class */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Fighter Name
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    value={playerName}
                    onChange={(e) => persistName(e.target.value)}
                    placeholder="Skyfighter"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1221] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Selected Class
                  </label>
                  <a
                    href="#heroes"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1221] border border-white/10 rounded-lg text-slate-100 flex items-center justify-between hover:border-white/25 transition-colors"
                  >
                    <span className="font-semibold capitalize">{selectedCharacter}</span>
                    {classIcon(selectedCharacter)}
                  </a>
                </div>
              </div>

              {/* Solo vs Bots */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-100">Solo vs AI Bots</span>
                  <div className="flex items-center gap-1 p-1 bg-[#0B1221] rounded-lg">
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        onClick={() => setSoloBotCount(n)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          soloBotCount === n
                            ? 'bg-slate-700 text-slate-50'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {n} {n === 1 ? 'Bot' : 'Bots'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => setView('PLAYING_PVE')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" />
                    Play Solo Match
                  </button>
                  <button
                    onClick={() => setView('PLAYING_TUTORIAL')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-cyan-300 bg-[#162138] hover:bg-[#1E2D4A] border border-cyan-400/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" />
                    Training Tutorial
                  </button>
                </div>
              </div>

              {/* Multiplayer Rooms (5-digit code) */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    Multiplayer Rooms
                  </span>
                  <span className="text-xs text-slate-400">5-digit invite code</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={handleCreateRoom}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-100 bg-[#162138] hover:bg-[#1E2D4A] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 text-amber-400" />
                    Create Room
                  </button>

                  <form onSubmit={handleJoinRoom} className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder="5-digit code"
                      className="min-w-0 flex-1 px-3 py-2 text-sm font-mono-nums bg-[#0B1221] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Join
                    </button>
                  </form>
                </div>

                {roomError && (
                  <p className="text-xs text-rose-300">{roomError}</p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Low-Poly Arena Key Art */}
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] rounded-xl overflow-hidden border border-white/10 bg-[#111B30]">
              <img
                src={HERO_BANNER_URL}
                alt="Skyforge Brawl floating low-poly sky islands above the abyssal void"
                referrerPolicy="no-referrer"
                className="w-full h-full lg:h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/90 via-[#0B1221]/20 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6">
                <p className="text-xs font-medium text-cyan-300">
                  Arena Mechanics
                </p>
                <p className="text-sm text-slate-200 mt-1 max-w-md">
                  Punch enemies for 1 damage and heavy knockback, toss bombs to shatter bridges,
                  and climb newly spawned sky islands as the Void rises.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Selectable Heroes */}
      <section id="heroes" className="max-w-[1200px] mx-auto px-6 py-12 border-t border-white/10">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-50 tracking-tight">Choose Your Fighter</h2>
          <p className="text-sm text-slate-400 mt-1">
            Each class starts with 12 Hitpoints and a distinct edge in vertical combat.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CHARACTER_CARDS.map((char) => {
            const isSelected = char.id === selectedCharacter;
            return (
              <button
                key={char.id}
                onClick={() => setSelectedCharacter(char.id)}
                className={`text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col bg-[#111B30] ${
                  isSelected
                    ? 'border-amber-400 ring-1 ring-amber-400/50'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div className="aspect-square w-full bg-[#162138] overflow-hidden relative">
                  <img
                    src={char.portraitUrl}
                    alt={`${char.name} low-poly portrait`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-50">{char.name}</h3>
                      {classIcon(char.id)}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{char.role}</p>

                    <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-xs">
                      <p className="text-slate-200">
                        <span className="font-semibold text-amber-400">{char.abilityName}:</span>{' '}
                        {char.abilityDesc}
                      </p>
                      <p className="text-slate-400">{char.passiveDesc}</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs font-mono-nums text-slate-300">
                    <span>{char.baseHp} HP</span>
                    <span>{char.baseJumps} Jumps</span>
                    <span>{char.startBlocks} Blocks</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rune Upgrades Compendium */}
      <section id="runes" className="max-w-[1200px] mx-auto px-6 py-12 border-t border-white/10">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-50 tracking-tight">Rune Shrine Upgrades</h2>
          <p className="text-sm text-slate-400 mt-1">
            Spend 2 Shards at floating island shrines to spin upgrades. All unlocked Runes carry
            over into every remaining round of the match.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {RUNE_LIST.map((rune) => (
            <div
              key={rune.id}
              className="bg-[#111B30] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-[11px] font-medium text-slate-400 capitalize">
                  {rune.rarity} · Max {rune.maxStacks}
                </div>
                <h3 className="text-sm font-bold mt-1" style={{ color: rune.color }}>
                  {rune.name}
                </h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{rune.shortDesc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* New Player Tutorial Guide */}
      <TutorialGuide
        onStartInteractiveTutorial={() => setView('PLAYING_TUTORIAL')}
      />

      {/* Global Leaderboard */}
      <div className="border-t border-white/10">
        <LeaderboardSection
          records={leaderboard}
          localRecord={localRecord}
          loading={lbLoading}
          error={lbError}
          signedInUid={user?.uid ?? null}
          onRefresh={() => void loadLeaderboard()}
          onSignIn={handleSignIn}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
