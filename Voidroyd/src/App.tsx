import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Users,
  Plus,
  LogIn,
  LogOut,
  Trophy,
  Swords,
  Settings,
  BookOpen,
  ArrowLeft,
  Bot,
} from 'lucide-react';
import type { CharacterId, GameState, PlayerInput } from './game/types.ts';
import { CHARACTER_CARDS } from './data/characters.ts';
import { CHARACTER_STATS } from './game/constants.ts';
import { GameArena } from './components/GameArena.tsx';
import { LeaderboardSection } from './components/LeaderboardSection.tsx';
import { RoomLobbyView, type LobbyMemberInfo } from './components/RoomLobbyView.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { AuthModal } from './user-login/AuthModal.tsx';
import { RetroCharacterSprite } from './components/RetroSprites.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { soundEngine } from './lib/audio.ts';
import { clearAuthToken, type AuthUser } from './user-login/authClient.ts';
import {
  fetchGlobalLeaderboard,
  loadLocalMatchStats,
  recordMatchStatsToServer,
  saveLocalMatchStats,
  type LeaderboardRecord,
} from './lib/api.ts';

type ScreenView = 'MENU' | 'LOBBY' | 'PLAYING_PVE' | 'PLAYING_PVP' | 'PLAYING_TUTORIAL';
type MenuTab = 'MAIN' | 'PLAY' | 'CLASS' | 'LEADERBOARD' | 'SETTINGS';

function AppShell() {
  const [view, setView] = useState<ScreenView>('MENU');
  const [menuTab, setMenuTab] = useState<MenuTab>('MAIN');

  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('voidroyd_name') || 'VoidRunner';
    } catch {
      return 'VoidRunner';
    }
  });
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('cleric');
  const [soloBotCount, setSoloBotCount] = useState(2);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);

  // Retro display & audio settings
  const [muted, setMuted] = useState(soundEngine.muted);
  const [crtScanlines, setCrtScanlines] = useState(true);

  // Username & Password Auth + Leaderboard state
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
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
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem('voidroyd_name', val);
    } catch {
      // ignore storage failure
    }
  };

  const toggleMute = () => {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  };

  const toggleCrt = () => {
    setCrtScanlines((v) => !v);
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
      username: authUser?.username || summary.name,
      favoriteClass: summary.character,
      wonMatch: summary.wonMatch,
      roundsWon: summary.roundsWon,
      kills: summary.kills,
      deaths: summary.deaths,
    });
    setLocalRecord(updatedLocal);

    if (authUser) {
      try {
        await recordMatchStatsToServer({
          favoriteClass: summary.character,
          wonMatch: summary.wonMatch,
          roundsWon: summary.roundsWon,
          kills: summary.kills,
          deaths: summary.deaths,
        });
        void loadLeaderboard();
      } catch {
        // silent fallback if session expired
      }
    }
  };

  const handleAuthSuccess = (user: AuthUser) => {
    setAuthUser(user);
    persistName(user.username);
  };

  const handleLogout = () => {
    clearAuthToken();
    setAuthUser(null);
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
        crtScanlines={crtScanlines}
        onToggleCrt={toggleCrt}
        onMatchFinished={handleMatchFinished}
        onExit={() => {
          setMuted(soundEngine.muted);
          setView('MENU');
        }}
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
        crtScanlines={crtScanlines}
        onToggleCrt={toggleCrt}
        onMatchFinished={() => {}}
        onExit={() => {
          setMuted(soundEngine.muted);
          setView('MENU');
        }}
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
        crtScanlines={crtScanlines}
        onToggleCrt={toggleCrt}
        onSendInput={(input: PlayerInput) => sendWs({ type: 'player_input', input })}
        onHostNextRound={() => sendWs({ type: 'next_round' })}
        onHostRematch={() => sendWs({ type: 'rematch' })}
        onMatchFinished={handleMatchFinished}
        onExit={() => {
          setMuted(soundEngine.muted);
          handleLeaveRoom();
        }}
      />
    );
  }

  if (view === 'LOBBY') {
    const me = lobbyMembers.find((m) => m.id === netPlayerId);
    return (
      <>
        {crtScanlines && <div className="pointer-events-none fixed inset-0 z-40 crt-scanlines" />}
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
      </>
    );
  }

  const activeCharMeta = CHARACTER_STATS[selectedCharacter];

  return (
    <div className="min-h-screen bg-[#0B0D14] text-[#F4F1DE] flex flex-col">
      {crtScanlines && <div className="pointer-events-none fixed inset-0 z-40 crt-scanlines" />}

      {/* Retro Arcade Top Bar */}
      <header className="border-b-2 border-[#2C354D] bg-[#141824] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-5 py-3.5 flex items-center justify-between gap-4">
          <button
            onClick={() => setMenuTab('MAIN')}
            className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#FFB000] hover:text-[#FFC947] cursor-pointer whitespace-nowrap shrink-0"
          >
            VOIDROYD
          </button>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMenuTab('SETTINGS')}
              className={`retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                menuTab === 'SETTINGS'
                  ? 'bg-[#00E5FF] text-[#0B0D14]'
                  : 'bg-[#1B2133] text-[#F4F1DE] hover:bg-[#232B42]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>

            {authUser ? (
              <button
                onClick={handleLogout}
                className="retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#FF3D5A] cursor-pointer whitespace-nowrap shrink-0"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
                {authUser.username}
              </button>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Login
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-8 flex flex-col justify-center">
        {/* MAIN MENU: Strictly Select Class, Play, and Leaderboard */}
        {menuTab === 'MAIN' && (
          <div className="max-w-lg mx-auto w-full space-y-6">
            <div className="retro-panel p-6 text-center space-y-4">
              <div className="text-xs font-bold tracking-widest text-[#00E5FF]">
                SKY-ISLAND PLATFORM FIGHTER
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wider text-[#FFB000]">
                VOIDROYD
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                Build sky bridges, shatter crystals for Rune Shards, spin upgrades across 5 rounds,
                and outclimb the rising Abyssal Void.
              </p>

              {/* Selected Fighter Preview */}
              <div className="bg-[#0B0D14] border-2 border-[#2C354D] p-3.5 flex items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 bg-[#141824] border border-[#2C354D] flex items-center justify-center shrink-0">
                    <RetroCharacterSprite character={selectedCharacter} size={46} />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Active Fighter</div>
                    <div className="text-sm font-bold text-[#F4F1DE]">
                      {activeCharMeta.name}
                    </div>
                    <div className="text-[11px] text-[#FFB000]">{activeCharMeta.abilityName}</div>
                  </div>
                </div>
                <div className="text-right font-mono-nums text-[11px] text-slate-300 space-y-0.5">
                  <div>{activeCharMeta.baseHp} HP</div>
                  <div>{activeCharMeta.baseJumps} Jumps</div>
                </div>
              </div>
            </div>

            {/* Only 3 Main Menu Buttons: Play, Select Class, Leaderboard */}
            <div className="space-y-3">
              <button
                onClick={() => setMenuTab('PLAY')}
                className="retro-btn w-full py-4 px-6 bg-[#FFB000] hover:bg-[#FFC947] text-[#0B0D14] font-bold text-base flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Play className="w-5 h-5" />
                  PLAY
                </span>
                <span className="text-xs">Solo · Rooms · Training</span>
              </button>

              <button
                onClick={() => setMenuTab('CLASS')}
                className="retro-btn w-full py-4 px-6 bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] font-bold text-base flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Swords className="w-5 h-5 text-[#00E5FF]" />
                  SELECT CLASS
                </span>
                <span className="text-xs text-[#FFB000]">{activeCharMeta.name}</span>
              </button>

              <button
                onClick={() => {
                  void loadLeaderboard();
                  setMenuTab('LEADERBOARD');
                }}
                className="retro-btn w-full py-4 px-6 bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] font-bold text-base flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Trophy className="w-5 h-5 text-[#FFB000]" />
                  LEADERBOARD
                </span>
                <span className="text-xs text-slate-400">Top Rankings</span>
              </button>
            </div>
          </div>
        )}

        {/* PLAY HUB: All Match Features (Solo vs Bots, Create/Join 5-Digit Rooms, Training Tutorial) */}
        {menuTab === 'PLAY' && (
          <div className="max-w-3xl mx-auto w-full space-y-5">
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={() => setMenuTab('MAIN')}
                className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Menu
              </button>
              <h2 className="text-xl font-bold text-[#FFB000]">PLAY VOIDROYD</h2>
            </div>

            {/* Fighter Name & Active Class Bar */}
            <div className="retro-panel p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Fighter Callsign
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => persistName(e.target.value)}
                  placeholder="VoidRunner"
                  className="w-full px-3 py-2 text-sm bg-[#0B0D14] border-2 border-[#2C354D] text-[#F4F1DE] focus:outline-none focus:border-[#FFB000]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Selected Fighter
                </label>
                <button
                  onClick={() => setMenuTab('CLASS')}
                  className="retro-btn w-full px-3 py-2 text-sm bg-[#0B0D14] hover:bg-[#1B2133] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-bold text-[#F4F1DE]">
                    <RetroCharacterSprite character={selectedCharacter} size={22} />
                    {activeCharMeta.name}
                  </span>
                  <span className="text-xs text-[#00E5FF]">Change</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Solo vs Bots + Training */}
              <div className="retro-panel p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#F4F1DE] flex items-center gap-2">
                      <Bot className="w-4 h-4 text-[#FFB000]" />
                      SOLO VS BOTS
                    </h3>
                    <span className="text-[11px] text-slate-400">First to 5 Wins</span>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 mb-2">Opponent Count</div>
                    <div className="grid grid-cols-3 gap-2 p-1 bg-[#0B0D14] border-2 border-[#2C354D]">
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          onClick={() => setSoloBotCount(n)}
                          className={`py-2 text-xs font-bold cursor-pointer ${
                            soloBotCount === n
                              ? 'bg-[#FFB000] text-[#0B0D14]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {n} {n === 1 ? 'Bot' : 'Bots'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    onClick={() => setView('PLAYING_PVE')}
                    className="retro-btn w-full py-3 text-sm font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Play Solo Match
                  </button>
                  <button
                    onClick={() => setView('PLAYING_TUTORIAL')}
                    className="retro-btn w-full py-2.5 text-xs font-bold text-[#00E5FF] bg-[#1B2133] hover:bg-[#232B42] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    Training Grounds Tutorial
                  </button>
                </div>
              </div>

              {/* Multiplayer 5-Digit Rooms */}
              <div className="retro-panel p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#F4F1DE] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#00E5FF]" />
                      MULTIPLAYER ROOMS
                    </h3>
                    <span className="text-[11px] text-slate-400">5-Digit Code</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Host a private sky arena for up to 4 friends or enter a friend&apos;s 5-digit
                    room code to join.
                  </p>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={handleCreateRoom}
                    className="retro-btn w-full py-3 text-sm font-bold text-[#F4F1DE] bg-[#1B2133] hover:bg-[#232B42] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#FFB000]" />
                    Create 5-Digit Room
                  </button>

                  <form onSubmit={handleJoinRoom} className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder="5-digit code"
                      className="min-w-0 flex-1 px-3 py-2.5 text-sm font-mono-nums bg-[#0B0D14] border-2 border-[#2C354D] text-[#F4F1DE] focus:outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="submit"
                      className="retro-btn px-5 py-2.5 text-xs font-bold text-[#0B0D14] bg-[#00E5FF] hover:bg-[#5CEEFF] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Join
                    </button>
                  </form>

                  {roomError && (
                    <p className="text-xs text-[#FF99A8] bg-[#2A0E16] border border-[#FF3D5A] px-3 py-2">
                      {roomError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SELECT CLASS SCREEN (Retro Sprites, No AI Images, No Keybind Clutter) */}
        {menuTab === 'CLASS' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                onClick={() => setMenuTab('MAIN')}
                className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Menu
              </button>
              <h2 className="text-xl font-bold text-[#FFB000]">SELECT CLASS</h2>
              <button
                onClick={() => setMenuTab('PLAY')}
                className="retro-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#FFB000] hover:bg-[#FFC947] text-[#0B0D14] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Proceed to Play
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CHARACTER_CARDS.map((char) => {
                const isSelected = char.id === selectedCharacter;
                return (
                  <button
                    key={char.id}
                    onClick={() => setSelectedCharacter(char.id)}
                    className={`text-left border-2 p-4 flex flex-col justify-between gap-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1D253B] border-[#FFB000] shadow-[4px_4px_0px_#FFB000]'
                        : 'bg-[#141824] border-[#2C354D] hover:border-slate-400 shadow-[4px_4px_0px_#05060A]'
                    }`}
                  >
                    <div>
                      <div className="w-full h-32 bg-[#0B0D14] border-2 border-[#2C354D] flex items-center justify-center mb-3">
                        <RetroCharacterSprite character={char.id} size={92} />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#F4F1DE]">{char.name}</h3>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-[#FFB000]">ACTIVE</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{char.role}</p>

                      <div className="mt-3 pt-3 border-t-2 border-[#2C354D] space-y-2 text-xs">
                        <p className="text-slate-200 leading-snug">
                          <span className="font-bold text-[#FFB000]">{char.abilityName}:</span>{' '}
                          {char.abilityDesc}
                        </p>
                        <p className="text-slate-400 leading-snug">{char.passiveDesc}</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#2C354D] flex items-center justify-between text-[11px] font-mono-nums text-slate-300">
                      <span>{char.baseHp} HP</span>
                      <span>{char.baseJumps} Jumps</span>
                      <span>{char.startBlocks} Blocks</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* LEADERBOARD SCREEN */}
        {menuTab === 'LEADERBOARD' && (
          <div className="space-y-5">
            <div>
              <button
                onClick={() => setMenuTab('MAIN')}
                className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Menu
              </button>
            </div>
            <LeaderboardSection
              records={leaderboard}
              localRecord={localRecord}
              loading={lbLoading}
              error={lbError}
              currentUsername={authUser?.username ?? null}
              onRefresh={() => void loadLeaderboard()}
              onOpenAuth={() => setShowAuthModal(true)}
            />
          </div>
        )}

        {/* SETTINGS TAB (Controls displayed ONLY here) */}
        {menuTab === 'SETTINGS' && (
          <div className="space-y-5">
            <div className="max-w-2xl mx-auto">
              <button
                onClick={() => setMenuTab('MAIN')}
                className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Menu
              </button>
            </div>
            <SettingsPanel
              muted={muted}
              crtScanlines={crtScanlines}
              onToggleMute={toggleMute}
              onToggleCrt={toggleCrt}
            />
          </div>
        )}
      </main>

      {showAuthModal && (
        <AuthModal
          onSuccess={handleAuthSuccess}
          onClose={() => setShowAuthModal(false)}
        />
      )}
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
