import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  LogOut,
  Shield,
  Heart,
  Box,
  Sparkles,
  Bomb,
  Zap,
  HelpCircle,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import type { CharacterId, GameState, PlayerInput } from '../game/types.ts';
import { CHARACTER_ORDER, CHARACTER_STATS } from '../game/constants.ts';
import {
  createInitialGameState,
  createTutorialGameState,
  startNextRound,
  stepGameState,
  switchTutorialCharacter,
  type PlayerSeed,
} from '../game/engine.ts';
import { computeBotInput, createEmptyInput, type BotMemory } from '../game/bot.ts';
import { consumeStateEvents, createRenderFx, renderGameCanvas, stepRenderFx } from '../game/renderer.ts';
import { countRune, RUNES } from '../game/runes.ts';
import { soundEngine } from '../lib/audio.ts';
import { RoundScoreboardModal } from './RoundScoreboardModal.tsx';

interface GameArenaProps {
  mode: 'pve' | 'pvp' | 'tutorial';
  localPlayerId: string;
  playerName: string;
  selectedCharacter: CharacterId;
  botCount: number;
  initialRemoteState?: GameState | null;
  isHost: boolean;
  onSendInput?: (input: PlayerInput) => void;
  onHostNextRound?: () => void;
  onHostRematch?: () => void;
  onMatchFinished: (summary: {
    wonMatch: boolean;
    roundsWon: number;
    kills: number;
    deaths: number;
    character: CharacterId;
    name: string;
  }) => void;
  onExit: () => void;
}

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  localPlayerId,
  playerName,
  selectedCharacter,
  botCount,
  initialRemoteState,
  isHost,
  onSendInput,
  onHostNextRound,
  onHostRematch,
  onMatchFinished,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxRef = useRef(createRenderFx());
  const localStateRef = useRef<GameState | null>(null);
  const remoteStateRef = useRef<GameState | null>(initialRemoteState ?? null);
  const botMemoriesRef = useRef<Record<string, BotMemory>>({});
  const matchReportedRef = useRef(false);

  const inputStateRef = useRef<PlayerInput>(createEmptyInput());
  const pendingEdgesRef = useRef({
    jumpPressed: false,
    punchPressed: false,
    buildPressed: false,
    bombPressed: false,
    abilityPressed: false,
    spinPressed: false,
  });

  const [hudState, setHudState] = useState<GameState | null>(initialRemoteState ?? null);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [showHelp, setShowHelp] = useState(false);

  const tutorialProgressRef = useRef({
    builtCount: 0,
    punchedOrBombed: false,
    spunRune: false,
    usedAbility: false,
    triedClasses: new Set<CharacterId>(),
    lastEventSeq: 0,
  });
  const [tutChecklist, setTutChecklist] = useState({
    built: false,
    attacked: false,
    spunRune: false,
    usedAbility: false,
    triedClassesCount: 1,
  });

  // Sync incoming remote multiplayer state
  useEffect(() => {
    if (mode === 'pvp' && initialRemoteState) {
      remoteStateRef.current = initialRemoteState;
      if (initialRemoteState.phase === 'COUNTDOWN' && initialRemoteState.round === 1) {
        matchReportedRef.current = false;
      }
      setHudState(initialRemoteState);
    }
  }, [mode, initialRemoteState]);

  // Initialize Solo PvE match
  const initSoloMatch = () => {
    const botClasses: CharacterId[] = ['knight', 'scout', 'merchant', 'cleric'].filter(
      (c) => c !== selectedCharacter
    ) as CharacterId[];
    const botNames = ['Vanguard Bot', 'Windrunner Bot', 'Gilded Bot', 'Sunwarden Bot'];

    const seeds: PlayerSeed[] = [
      {
        id: localPlayerId,
        name: playerName || 'Skyfighter',
        character: selectedCharacter,
        isBot: false,
      },
    ];
    const mems: Record<string, BotMemory> = {};
    const count = Math.max(1, Math.min(3, botCount));
    for (let i = 0; i < count; i++) {
      const botId = `bot_${i + 1}`;
      seeds.push({
        id: botId,
        name: botNames[i % botNames.length],
        character: botClasses[i % botClasses.length],
        isBot: true,
      });
      mems[botId] = {
        decisionTimer: 0,
        targetX: 0,
        targetY: 0,
        wanderDir: i % 2 === 0 ? 1 : -1,
        stuckTimer: 0,
        lastX: 0,
      };
    }

    botMemoriesRef.current = mems;
    const gs = createInitialGameState('pve', seeds);
    localStateRef.current = gs;
    fxRef.current = createRenderFx();
    matchReportedRef.current = false;
    setHudState({ ...gs });
  };

  const initTutorialMatch = () => {
    const gs = createTutorialGameState(
      localPlayerId,
      playerName || 'Trainee',
      selectedCharacter
    );
    localStateRef.current = gs;
    fxRef.current = createRenderFx();
    matchReportedRef.current = false;
    tutorialProgressRef.current = {
      builtCount: 0,
      punchedOrBombed: false,
      spunRune: false,
      usedAbility: false,
      triedClasses: new Set<CharacterId>([selectedCharacter]),
      lastEventSeq: 0,
    };
    setTutChecklist({
      built: false,
      attacked: false,
      spunRune: false,
      usedAbility: false,
      triedClassesCount: 1,
    });
    setHudState({ ...gs });
  };

  useEffect(() => {
    if (mode === 'pve') {
      initSoloMatch();
    } else if (mode === 'tutorial') {
      initTutorialMatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedCharacter, botCount, localPlayerId, playerName]);

  // Keyboard & mouse listeners
  useEffect(() => {
    const downKeys = new Set<string>();

    const updateHeldDirections = () => {
      const inp = inputStateRef.current;
      inp.left = downKeys.has('KeyA') || downKeys.has('ArrowLeft');
      inp.right = downKeys.has('KeyD') || downKeys.has('ArrowRight');
      inp.up = downKeys.has('KeyW') || downKeys.has('ArrowUp');
      inp.down = downKeys.has('KeyS') || downKeys.has('ArrowDown');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape') {
        setShowHelp((prev) => !prev);
        return;
      }

      const firstPress = !downKeys.has(e.code);
      downKeys.add(e.code);
      updateHeldDirections();

      if (!firstPress) return;

      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        pendingEdgesRef.current.jumpPressed = true;
      }
      if (e.code === 'KeyJ') {
        pendingEdgesRef.current.punchPressed = true;
      }
      if (e.code === 'KeyK' || e.code === 'KeyB') {
        pendingEdgesRef.current.buildPressed = true;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyG') {
        pendingEdgesRef.current.bombPressed = true;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyL') {
        pendingEdgesRef.current.abilityPressed = true;
      }
      if (e.code === 'KeyE' || e.code === 'KeyF') {
        pendingEdgesRef.current.spinPressed = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      downKeys.delete(e.code);
      updateHeldDirections();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60fps loop (simulation in PvE + canvas rendering in both PvE & PvP)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let netSendAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      const fx = fxRef.current;

      const frameInput: PlayerInput = {
        ...inputStateRef.current,
        jumpPressed: pendingEdgesRef.current.jumpPressed,
        punchPressed: pendingEdgesRef.current.punchPressed,
        buildPressed: pendingEdgesRef.current.buildPressed,
        bombPressed: pendingEdgesRef.current.bombPressed,
        abilityPressed: pendingEdgesRef.current.abilityPressed,
        spinPressed: pendingEdgesRef.current.spinPressed,
      };

      if ((mode === 'pve' || mode === 'tutorial') && localStateRef.current) {
        const gs = localStateRef.current;
        pendingEdgesRef.current = {
          jumpPressed: false,
          punchPressed: false,
          buildPressed: false,
          bombPressed: false,
          abilityPressed: false,
          spinPressed: false,
        };

        const tickInputs: Record<string, PlayerInput> = {
          [localPlayerId]: frameInput,
        };
        if (mode === 'pve') {
          for (const p of gs.players) {
            if (p.isBot) {
              const mem = botMemoriesRef.current[p.id];
              if (mem) {
                tickInputs[p.id] = computeBotInput(gs, p, dt, mem);
              }
            }
          }
        }
        stepGameState(gs, tickInputs, dt);
        consumeStateEvents(fx, gs);

        if (mode === 'tutorial') {
          const prog = tutorialProgressRef.current;
          let changed = false;
          for (const ev of gs.events) {
            if (ev.seq <= prog.lastEventSeq) continue;
            prog.lastEventSeq = ev.seq;
            if (ev.playerId === localPlayerId) {
              if (ev.type === 'block_place') {
                prog.builtCount += 1;
                changed = true;
              } else if (ev.type === 'punch' || ev.type === 'bomb_explode') {
                prog.punchedOrBombed = true;
                changed = true;
              } else if (ev.type === 'rune_spin') {
                prog.spunRune = true;
                changed = true;
              } else if (ev.type === 'heal' || ev.type === 'dash' || ev.type === 'pickup') {
                if (frameInput.abilityPressed || ev.text === 'AEGIS BASH' || ev.text === 'GALE DASH' || ev.text === '+1 SHARD') {
                  prog.usedAbility = true;
                  changed = true;
                }
              }
            }
          }
          if (frameInput.abilityPressed) {
            prog.usedAbility = true;
            changed = true;
          }
          if (frameInput.bombPressed) {
            prog.punchedOrBombed = true;
            changed = true;
          }
          if (changed) {
            setTutChecklist({
              built: prog.builtCount >= 3,
              attacked: prog.punchedOrBombed,
              spunRune: prog.spunRune,
              usedAbility: prog.usedAbility,
              triedClassesCount: prog.triedClasses.size,
            });
          }
        }

        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.08 || gs.phase !== hudState?.phase) {
          hudSyncAccum = 0;
          setHudState({ ...gs });
        }
      } else if (mode === 'pvp') {
        if (remoteStateRef.current) {
          consumeStateEvents(fx, remoteStateRef.current);
        }
        netSendAccum += dt;
        const hasAction =
          frameInput.jumpPressed ||
          frameInput.punchPressed ||
          frameInput.buildPressed ||
          frameInput.bombPressed ||
          frameInput.abilityPressed ||
          frameInput.spinPressed;

        if (hasAction || netSendAccum >= 1 / 30) {
          netSendAccum = 0;
          onSendInput?.(frameInput);
          pendingEdgesRef.current = {
            jumpPressed: false,
            punchPressed: false,
            buildPressed: false,
            bombPressed: false,
            abilityPressed: false,
            spinPressed: false,
          };
        }
      }

      const activeState = mode === 'pve' || mode === 'tutorial' ? localStateRef.current : remoteStateRef.current;
      if (activeState && activeState.phase === 'MATCH_OVER' && !matchReportedRef.current) {
        matchReportedRef.current = true;
        const me = activeState.players.find((p) => p.id === localPlayerId);
        if (me) {
          onMatchFinished({
            wonMatch: activeState.matchWinnerId === localPlayerId,
            roundsWon: me.roundWins,
            kills: me.kills,
            deaths: me.deaths,
            character: me.character,
            name: me.name,
          });
        }
      }

      stepRenderFx(fx, dt);

      if (canvas && activeState) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(320, Math.floor(rect.width * dpr));
        const targetH = Math.max(240, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderGameCanvas(ctx, rect.width, rect.height, activeState, localPlayerId, frameInput, fx);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, localPlayerId]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const fx = fxRef.current;
    inputStateRef.current.aimX = sx - rect.width / 2 + fx.camX;
    inputStateRef.current.aimY = sy - rect.height / 2 + fx.camY;
    inputStateRef.current.hasAim = true;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    handleMouseMove(e);
    if (e.button === 0) {
      pendingEdgesRef.current.punchPressed = true;
    } else if (e.button === 2) {
      pendingEdgesRef.current.buildPressed = true;
    }
  };

  const toggleMute = () => {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  };

  const state = hudState;
  const localPlayer = state?.players.find((p) => p.id === localPlayerId) ?? state?.players[0] ?? null;
  const charMeta = localPlayer ? CHARACTER_STATS[localPlayer.character] : CHARACTER_STATS[selectedCharacter];

  const voidCountdown = state
    ? Math.max(0, Math.ceil(state.voidStartTime - state.roundTime))
    : 15;

  const groupedRunes = localPlayer
    ? Array.from(new Set(localPlayer.runes)).map((id) => ({
        def: RUNES[id],
        count: countRune(localPlayer.runes, id),
      }))
    : [];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B1221] select-none">
      {/* Main 60fps Low-Poly Canvas */}
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full block cursor-crosshair"
      />

      {/* Top HUD Strip */}
      {state && (
        <div className="pointer-events-none absolute top-0 inset-x-0 z-20 p-3 flex items-start justify-between gap-4">
          {/* Match & Void Timer */}
          <div className="pointer-events-auto flex items-center gap-4 bg-[#0B1221]/85 backdrop-blur-md border border-white/10 rounded-xl px-4 py-2">
            <div>
              <div className="text-[11px] text-slate-400">
                {mode === 'tutorial'
                  ? 'Training Grounds · Safe Practice'
                  : state.roomCode
                    ? `Room ${state.roomCode} · First to ${state.targetWins}`
                    : `Solo Arena · First to ${state.targetWins}`}
              </div>
              <div className="text-sm font-bold text-slate-50 font-mono-nums">
                {mode === 'tutorial' ? 'Interactive Tutorial' : `Round ${state.round}`}
              </div>
            </div>

            {mode !== 'tutorial' && (
              <>
                <div className="h-7 w-px bg-white/10" />
                <div>
                  <div className="text-[11px] text-slate-400">Abyssal Void</div>
                  <div
                    className={`text-sm font-bold font-mono-nums ${
                      state.voidActive ? 'text-violet-400' : 'text-slate-200'
                    }`}
                  >
                    {state.voidActive ? 'RISING UP' : `Rises in ${voidCountdown}s`}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Center Fighter Round Wins (hidden in tutorial) */}
          {mode !== 'tutorial' && (
            <div className="hidden md:flex items-center gap-2 bg-[#0B1221]/85 backdrop-blur-md border border-white/10 rounded-xl px-4 py-2">
              {state.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg ${
                    p.id === localPlayerId ? 'bg-amber-500/15' : ''
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: p.accentColor }}
                  />
                  <span className="text-xs font-medium text-slate-200 max-w-[90px] truncate">
                    {p.name}
                  </span>
                  <span className="text-xs font-mono-nums font-bold text-amber-400">
                    {p.roundWins}/{state.targetWins}
                  </span>
                  {!p.alive && (
                    <span className="text-[11px] font-semibold text-rose-400">KO</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Right Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onClick={() => setShowHelp((v) => !v)}
              title="Controls"
              className="p-2.5 bg-[#0B1221]/85 hover:bg-[#16233E] text-slate-200 border border-white/10 rounded-xl transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2.5 bg-[#0B1221]/85 hover:bg-[#16233E] text-slate-200 border border-white/10 rounded-xl transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#0B1221]/85 hover:bg-rose-950/80 border border-white/10 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>
      )}

      {/* Interactive Training Checklist & Class Switcher */}
      {mode === 'tutorial' && localPlayer && (
        <div className="pointer-events-auto absolute top-20 right-3 z-20 w-80 max-w-[calc(100vw-24px)] bg-[#0B1221]/90 backdrop-blur-md border border-white/10 rounded-xl p-4 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-50">Training Checklist</h3>
            <span className="text-xs font-mono-nums text-cyan-300">
              {[
                tutChecklist.built,
                tutChecklist.attacked,
                tutChecklist.spunRune,
                tutChecklist.usedAbility,
                tutChecklist.triedClassesCount >= 4,
              ].filter(Boolean).length}
              /5 Done
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-start gap-2">
              {tutChecklist.built ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.built ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Place 3 blocks (Right-Click / K) to bridge toward the right island.
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.attacked ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.attacked ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Punch crystals/dummy (Left-Click / J) or throw a Bomb (Shift).
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.spunRune ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.spunRune ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Press E near the glowing Rune Shrine (costs 2 Shards) to roll a Rune.
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.usedAbility ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.usedAbility ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Press Q to cast your Class Ability ({charMeta.abilityName}).
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.triedClassesCount >= 4 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span
                className={
                  tutChecklist.triedClassesCount >= 4 ? 'text-slate-400 line-through' : 'text-slate-200'
                }
              >
                Switch & test all 4 classes below ({tutChecklist.triedClassesCount}/4).
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-white/10">
            <div className="text-[11px] font-medium text-slate-400 mb-1.5">
              Switch Class Live
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CHARACTER_ORDER.map((cid) => {
                const active = localPlayer.character === cid;
                const info = CHARACTER_STATS[cid];
                return (
                  <button
                    key={cid}
                    onClick={() => {
                      if (!localStateRef.current) return;
                      switchTutorialCharacter(localStateRef.current, localPlayerId, cid);
                      tutorialProgressRef.current.triedClasses.add(cid);
                      setTutChecklist((prev) => ({
                        ...prev,
                        triedClassesCount: tutorialProgressRef.current.triedClasses.size,
                      }));
                      setHudState({ ...localStateRef.current });
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-[#162138] text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {info.name}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-300 leading-snug">
              <span className="font-semibold text-amber-400">{charMeta.abilityName}:</span>{' '}
              {charMeta.abilityDesc}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 leading-snug">{charMeta.passiveDesc}</p>
          </div>
        </div>
      )}

      {/* Round Start Countdown Banner */}
      {state?.phase === 'COUNTDOWN' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="bg-[#0B1221]/90 border border-amber-400/40 rounded-2xl px-8 py-5 text-center shadow-2xl">
            <p className="text-xs font-semibold text-amber-400">Round {state.round}</p>
            <p className="text-4xl font-extrabold font-mono-nums text-slate-50 mt-1">
              {Math.max(1, Math.ceil(state.phaseTimer))}
            </p>
          </div>
        </div>
      )}

      {/* Active Rune Spin Reveal Toast */}
      {localPlayer?.activeSpin && (
        <div className="pointer-events-none fixed top-20 inset-x-0 z-20 flex justify-center px-4">
          <div className="bg-[#0B1221]/92 border border-cyan-400/40 rounded-xl px-5 py-3 text-center shadow-xl">
            <div className="text-xs text-cyan-300 font-medium">
              Rune Unlocked · {RUNES[localPlayer.activeSpin.runeId].rarity}
            </div>
            <div
              className="text-lg font-bold"
              style={{ color: RUNES[localPlayer.activeSpin.runeId].color }}
            >
              {RUNES[localPlayer.activeSpin.runeId].name}
            </div>
            <div className="text-xs text-slate-300">
              {RUNES[localPlayer.activeSpin.runeId].shortDesc}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Left Local Player HUD */}
      {localPlayer && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-2 max-w-sm">
          {groupedRunes.length > 0 && (
            <div className="flex flex-wrap gap-1.5 bg-[#0B1221]/82 backdrop-blur-md border border-white/10 rounded-lg px-3 py-1.5 text-xs">
              {groupedRunes.map(({ def, count }) => (
                <span key={def.id} style={{ color: def.color }} className="font-semibold">
                  {def.name}
                  {count > 1 ? ` ×${count}` : ''}
                </span>
              ))}
            </div>
          )}

          <div className="bg-[#0B1221]/88 backdrop-blur-md border border-white/10 rounded-xl p-3.5 shadow-xl">
            <div className="flex items-center justify-between gap-4 mb-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-xs"
                  style={{ backgroundColor: localPlayer.accentColor }}
                />
                <span className="text-sm font-bold text-slate-100">{localPlayer.name}</span>
                <span className="text-xs text-slate-400">· {charMeta.name}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono-nums">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <Heart className="w-3.5 h-3.5" />
                  {localPlayer.hp}/{localPlayer.maxHp}
                </span>
                {localPlayer.armor > 0 && (
                  <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                    <Shield className="w-3.5 h-3.5" />
                    {localPlayer.armor}
                  </span>
                )}
              </div>
            </div>

            {/* HP Progress Bar */}
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mb-3">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, (localPlayer.hp / localPlayer.maxHp) * 100))}%`,
                  backgroundColor:
                    localPlayer.hp / localPlayer.maxHp > 0.45
                      ? '#10B981'
                      : localPlayer.hp / localPlayer.maxHp > 0.22
                        ? '#F59E0B'
                        : '#EF4444',
                }}
              />
            </div>

            {/* Resources & Cooldowns */}
            <div className="grid grid-cols-4 gap-2 text-xs">
              <div className="bg-white/[0.04] rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Box className="w-3 h-3 text-amber-400" /> Blocks
                </div>
                <div className="font-mono-nums font-bold text-slate-100">{localPlayer.blocks}</div>
              </div>
              <div className="bg-white/[0.04] rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-cyan-400" /> Shards
                </div>
                <div className="font-mono-nums font-bold text-cyan-300">{localPlayer.shards}</div>
              </div>
              <div className="bg-white/[0.04] rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Bomb className="w-3 h-3 text-orange-400" /> Bomb
                </div>
                <div className="font-mono-nums font-bold text-slate-100">
                  {localPlayer.bombCd <= 0 ? 'Ready' : `${localPlayer.bombCd.toFixed(1)}s`}
                </div>
              </div>
              <div className="bg-white/[0.04] rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-300" /> {charMeta.abilityName.split(' ')[0]}
                </div>
                <div className="font-mono-nums font-bold text-slate-100">
                  {localPlayer.abilityCd <= 0 ? 'Ready' : `${localPlayer.abilityCd.toFixed(1)}s`}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Right Controls Strip */}
      <div className="pointer-events-none hidden lg:flex items-center gap-3 absolute bottom-3 right-3 z-20 bg-[#0B1221]/80 backdrop-blur-md border border-white/10 rounded-xl px-4 py-2 text-xs text-slate-300">
        <span>A / D Move</span>
        <span className="text-slate-600">·</span>
        <span>Space Jump ({localPlayer?.jumpsLeft ?? 0} left)</span>
        <span className="text-slate-600">·</span>
        <span>Click / J Punch</span>
        <span className="text-slate-600">·</span>
        <span>Right-Click / K Build</span>
        <span className="text-slate-600">·</span>
        <span>Shift Bomb</span>
        <span className="text-slate-600">·</span>
        <span>Q Ability</span>
        <span className="text-slate-600">·</span>
        <span>E Spin Rune</span>
      </div>

      {/* Help / Pause Overlay */}
      {showHelp && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060B16]/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#111B30] border border-white/10 rounded-xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-50 mb-3">Controls & Arena Guide</h3>
            <div className="space-y-2 text-sm text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Move</span>
                <span className="font-mono-nums">A / D or Arrow Keys</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Jump / Air Jump</span>
                <span className="font-mono-nums">W / Space / Up</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Punch (1 Dmg + Knockback)</span>
                <span className="font-mono-nums">Left Click or J</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Place Destructible Block</span>
                <span className="font-mono-nums">Right Click or K</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Throw Bomb</span>
                <span className="font-mono-nums">Shift or G</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Class Ability ({charMeta.abilityName})</span>
                <span className="font-mono-nums">Q or L</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Spin Rune Shrine (2 Shards)</span>
                <span className="font-mono-nums">E or F</span>
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-400 leading-relaxed">
              Break cyan crystal blocks on outer islands to gather Rune Shards and building blocks.
              After 15 seconds, the Void rises from below—keep climbing to newly generated sky islands.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={onExit}
                className="px-4 py-2 text-sm font-medium text-rose-300 bg-rose-950/50 hover:bg-rose-950 rounded-lg cursor-pointer"
              >
                Leave Match
              </button>
              <button
                onClick={() => setShowHelp(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
              >
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Round Over / Match Over Scoreboard */}
      {state && (state.phase === 'ROUND_OVER' || state.phase === 'MATCH_OVER') && (
        <RoundScoreboardModal
          state={state}
          localPlayerId={localPlayerId}
          isHost={mode === 'pve' ? true : isHost}
          onNextRound={() => {
            if (mode === 'pve' && localStateRef.current) {
              startNextRound(localStateRef.current);
              setHudState({ ...localStateRef.current });
            } else {
              onHostNextRound?.();
            }
          }}
          onRematch={() => {
            if (mode === 'pve') {
              initSoloMatch();
            } else {
              onHostRematch?.();
            }
          }}
          onExit={onExit}
        />
      )}
    </div>
  );
};
