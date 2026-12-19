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
  Settings,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import type { CharacterId, GameState, PlayerInput } from '../game/types.ts';
import {
  BOMB_CHARGE_DURATION,
  BOMB_COOLDOWN,
  CHARACTER_ORDER,
  CHARACTER_STATS,
  MAX_BLOCKS_CARRY,
} from '../game/constants.ts';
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
import { RuneCaseSpinner } from './RuneCaseSpinner.tsx';
import { SettingsPanel } from './SettingsPanel.tsx';

interface GameArenaProps {
  mode: 'pve' | 'pvp' | 'tutorial';
  localPlayerId: string;
  playerName: string;
  selectedCharacter: CharacterId;
  botCount: number;
  initialRemoteState?: GameState | null;
  isHost: boolean;
  crtScanlines: boolean;
  onToggleCrt: () => void;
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

const ABILITY_BASE_CD: Record<CharacterId, number> = {
  cleric: 14,
  knight: 12,
  merchant: 5,
  scout: 10,
};

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  localPlayerId,
  playerName,
  selectedCharacter,
  botCount,
  initialRemoteState,
  isHost,
  crtScanlines,
  onToggleCrt,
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

  const downKeysRef = useRef<Set<string>>(new Set());
  const shiftLeftRef = useRef(false);
  const shiftRightRef = useRef(false);
  const shiftGenericRef = useRef(false);
  const localChargeRef = useRef({ charging: false, charge: 0 });
  const lastHudChargingRef = useRef(false);
  const mouseScreenRef = useRef({ sx: 0, sy: 0, active: false });
  const lastHudPhaseRef = useRef<string | null>(null);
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
  const [showSettings, setShowSettings] = useState(false);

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

  const resetHeldInputs = () => {
    downKeysRef.current.clear();
    shiftLeftRef.current = false;
    shiftRightRef.current = false;
    shiftGenericRef.current = false;
    localChargeRef.current = { charging: false, charge: 0 };
    inputStateRef.current.left = false;
    inputStateRef.current.right = false;
    inputStateRef.current.up = false;
    inputStateRef.current.down = false;
    inputStateRef.current.bombHeld = false;
    pendingEdgesRef.current = {
      jumpPressed: false,
      punchPressed: false,
      buildPressed: false,
      bombPressed: false,
      abilityPressed: false,
      spinPressed: false,
    };
  };

  // Clear stuck movement keys whenever Settings overlay opens
  useEffect(() => {
    if (showSettings) {
      resetHeldInputs();
    }
  }, [showSettings]);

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

  const initSoloMatch = () => {
    const botClasses: CharacterId[] = ['knight', 'scout', 'merchant', 'cleric'].filter(
      (c) => c !== selectedCharacter
    ) as CharacterId[];
    const botNames = ['IronBot', 'ZephyrBot', 'GildedBot', 'DawnBot'];

    const seeds: PlayerSeed[] = [
      {
        id: localPlayerId,
        name: playerName || 'VoidRunner',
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
    resetHeldInputs();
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
    resetHeldInputs();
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

  // Keyboard & window focus listeners (prevents movement lock & dropped Shift holds)
  useEffect(() => {
    const updateHeldDirections = () => {
      const keys = downKeysRef.current;
      const inp = inputStateRef.current;
      inp.left = keys.has('KeyA') || keys.has('ArrowLeft');
      inp.right = keys.has('KeyD') || keys.has('ArrowRight');
      inp.up = keys.has('KeyW') || keys.has('ArrowUp');
      inp.down = keys.has('KeyS') || keys.has('ArrowDown');
      inp.bombHeld =
        shiftLeftRef.current ||
        shiftRightRef.current ||
        shiftGenericRef.current ||
        keys.has('ShiftLeft') ||
        keys.has('ShiftRight') ||
        keys.has('KeyG');
    };

    const isShiftEvent = (e: KeyboardEvent): boolean =>
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight' ||
      e.key === 'Shift' ||
      e.key === 'ShiftLeft' ||
      e.key === 'ShiftRight';

    const onKeyDown = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape') {
        setShowSettings((prev) => !prev);
        return;
      }

      const modShift = e.shiftKey || (typeof e.getModifierState === 'function' && e.getModifierState('Shift'));
      if (e.code === 'ShiftLeft') {
        shiftLeftRef.current = true;
      } else if (e.code === 'ShiftRight') {
        shiftRightRef.current = true;
      } else if (isShiftEvent(e)) {
        if (e.location === 2) shiftRightRef.current = true;
        else if (e.location === 1) shiftLeftRef.current = true;
        else shiftGenericRef.current = true;
      } else if (modShift) {
        // Catch Shift if pressed just before focus entered the window
        if (!shiftLeftRef.current && !shiftRightRef.current) {
          shiftGenericRef.current = true;
        }
      }

      const keys = downKeysRef.current;
      const firstPress = !e.code || !keys.has(e.code);
      if (e.code) keys.add(e.code);
      updateHeldDirections();

      if (!firstPress || e.repeat) return;

      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        pendingEdgesRef.current.jumpPressed = true;
      }
      if (e.code === 'KeyJ') {
        pendingEdgesRef.current.punchPressed = true;
      }
      if (e.code === 'KeyK' || e.code === 'KeyB') {
        pendingEdgesRef.current.buildPressed = true;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyL') {
        pendingEdgesRef.current.abilityPressed = true;
      }
      if (e.code === 'KeyE' || e.code === 'KeyF') {
        pendingEdgesRef.current.spinPressed = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const wasBomb = inputStateRef.current.bombHeld;
      if (e.code) downKeysRef.current.delete(e.code);

      // Only release Shift flags on actual Shift keyup events — never let releasing A/D/W/Space cancel a charge!
      if (e.code === 'ShiftLeft') {
        shiftLeftRef.current = false;
        if (!e.shiftKey) {
          shiftRightRef.current = false;
          shiftGenericRef.current = false;
          downKeysRef.current.delete('ShiftRight');
        }
      } else if (e.code === 'ShiftRight') {
        shiftRightRef.current = false;
        if (!e.shiftKey) {
          shiftLeftRef.current = false;
          shiftGenericRef.current = false;
          downKeysRef.current.delete('ShiftLeft');
        }
      } else if (isShiftEvent(e)) {
        shiftGenericRef.current = false;
        if (e.location === 2) shiftRightRef.current = false;
        else if (e.location === 1) shiftLeftRef.current = false;
        if (!e.shiftKey) {
          shiftLeftRef.current = false;
          shiftRightRef.current = false;
          downKeysRef.current.delete('ShiftLeft');
          downKeysRef.current.delete('ShiftRight');
        }
      }

      updateHeldDirections();
      if (wasBomb && !inputStateRef.current.bombHeld) {
        // Ensures even an ultra-fast tap between frames throws cleanly
        pendingEdgesRef.current.bombPressed = true;
      }
    };

    const onBlur = () => {
      resetHeldInputs();
    };

    const onVisibility = () => {
      if (document.hidden) {
        resetHeldInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Main 60fps loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let netSendAccum = 0;
    let prevBombHeld = false;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      const fx = fxRef.current;

      // Keep world aim synced with live camera even when mouse rests over canvas
      if (canvas && mouseScreenRef.current.active) {
        const rect = canvas.getBoundingClientRect();
        inputStateRef.current.aimX = mouseScreenRef.current.sx - rect.width / 2 + fx.camX;
        inputStateRef.current.aimY = mouseScreenRef.current.sy - rect.height / 2 + fx.camY;
        inputStateRef.current.hasAim = true;
      } else {
        inputStateRef.current.hasAim = false;
      }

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
              } else if (
                ev.type === 'heal' ||
                ev.type === 'dash' ||
                ev.type === 'shard_throw'
              ) {
                prog.usedAbility = true;
                changed = true;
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

        const localP = gs.players.find((p) => p.id === localPlayerId);
        const chargingNow = Boolean(localP?.bombCharging);
        localChargeRef.current = {
          charging: chargingNow,
          charge: localP?.bombCharge ?? 0,
        };
        hudSyncAccum += dt;
        if (
          hudSyncAccum >= 0.065 ||
          gs.phase !== lastHudPhaseRef.current ||
          chargingNow !== lastHudChargingRef.current
        ) {
          hudSyncAccum = 0;
          lastHudPhaseRef.current = gs.phase;
          lastHudChargingRef.current = chargingNow;
          setHudState({ ...gs });
        }
      } else if (mode === 'pvp') {
        if (remoteStateRef.current) {
          consumeStateEvents(fx, remoteStateRef.current);
        }
        netSendAccum += dt;
        const bombHeldChanged = frameInput.bombHeld !== prevBombHeld;
        const hasAction =
          bombHeldChanged ||
          frameInput.jumpPressed ||
          frameInput.punchPressed ||
          frameInput.buildPressed ||
          frameInput.bombPressed ||
          frameInput.abilityPressed ||
          frameInput.spinPressed;

        if (hasAction || netSendAccum >= 1 / 30) {
          netSendAccum = 0;
          prevBombHeld = frameInput.bombHeld;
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

      const activeState =
        mode === 'pve' || mode === 'tutorial' ? localStateRef.current : remoteStateRef.current;

      // Zero-latency local charge visual prediction for PvP
      if (mode === 'pvp' && activeState) {
        const meNet = activeState.players.find((p) => p.id === localPlayerId);
        if (
          meNet &&
          meNet.alive &&
          activeState.phase === 'FIGHTING' &&
          meNet.bombCd <= 0 &&
          frameInput.bombHeld
        ) {
          const nextCharge = Math.min(
            1,
            (localChargeRef.current.charging ? localChargeRef.current.charge : meNet.bombCharge) +
              dt / BOMB_CHARGE_DURATION
          );
          localChargeRef.current = { charging: true, charge: nextCharge };
        } else {
          localChargeRef.current = { charging: false, charge: 0 };
        }
      }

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
          renderGameCanvas(
            ctx,
            rect.width,
            rect.height,
            activeState,
            localPlayerId,
            frameInput,
            fx,
            localChargeRef.current
          );
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, localPlayerId]);

  const syncMouseAim = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const fx = fxRef.current;
    mouseScreenRef.current = { sx, sy, active: true };
    inputStateRef.current.aimX = sx - rect.width / 2 + fx.camX;
    inputStateRef.current.aimY = sy - rect.height / 2 + fx.camY;
    inputStateRef.current.hasAim = true;
    // Catch Shift modifier if held before focus entered the preview iframe
    if (e.shiftKey || (typeof e.getModifierState === 'function' && e.getModifierState('Shift'))) {
      if (!shiftLeftRef.current && !shiftRightRef.current) {
        shiftGenericRef.current = true;
      }
      inputStateRef.current.bombHeld = true;
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    syncMouseAim(e);
  };

  const handleMouseLeave = () => {
    mouseScreenRef.current.active = false;
    inputStateRef.current.hasAim = false;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.currentTarget.focus();
    syncMouseAim(e);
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
  const charMeta = localPlayer
    ? CHARACTER_STATS[localPlayer.character]
    : CHARACTER_STATS[selectedCharacter];

  const voidCountdown = state ? Math.max(0, Math.ceil(state.voidStartTime - state.roundTime)) : 15;
  const pvpGraceRemaining =
    state && state.mode !== 'tutorial'
      ? Math.max(0, Math.ceil(state.pvpGraceSeconds - state.roundTime))
      : 0;

  const groupedRunes = localPlayer
    ? Array.from(new Set(localPlayer.runes)).map((id) => ({
        def: RUNES[id],
        count: countRune(localPlayer.runes, id),
      }))
    : [];

  // Clear HUD formatting helpers
  const hpDisplay = localPlayer
    ? Number.isInteger(localPlayer.hp)
      ? `${localPlayer.hp}`
      : localPlayer.hp.toFixed(1)
    : '12';
  const hpPct = localPlayer
    ? Math.max(0, Math.min(100, (localPlayer.hp / localPlayer.maxHp) * 100))
    : 100;

  const bombPct = localPlayer
    ? localPlayer.bombCd <= 0
      ? 100
      : Math.max(0, Math.min(100, ((BOMB_COOLDOWN - localPlayer.bombCd) / BOMB_COOLDOWN) * 100))
    : 100;

  const abilityMaxCd = ABILITY_BASE_CD[localPlayer?.character ?? selectedCharacter];
  const abilityActiveTime = localPlayer
    ? Math.max(localPlayer.invulnTimer, localPlayer.invisTimer, localPlayer.knightBuffTimer)
    : 0;

  let abilityLabel = 'READY';
  let abilityColor = '#00E676';
  let abilityPct = 100;

  if (localPlayer) {
    if (abilityActiveTime > 0) {
      abilityLabel = `ON ${abilityActiveTime.toFixed(1)}s`;
      abilityColor = '#FFB000';
      abilityPct = 100;
    } else if (localPlayer.abilityCd > 0) {
      abilityLabel = `${localPlayer.abilityCd.toFixed(1)}s`;
      abilityColor = '#94A3B8';
      abilityPct = Math.max(
        0,
        Math.min(100, ((abilityMaxCd - localPlayer.abilityCd) / abilityMaxCd) * 100)
      );
    } else if (localPlayer.character === 'scout' && localPlayer.combatTimer > 0) {
      abilityLabel = `COMBAT ${localPlayer.combatTimer.toFixed(1)}s`;
      abilityColor = '#FF3D5A';
      abilityPct = 35;
    } else if (localPlayer.character === 'merchant' && localPlayer.shards < 2) {
      abilityLabel = 'NEED 2';
      abilityColor = '#FFB000';
      abilityPct = 50;
    }
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B0D14] select-none">
      {/* Main 60fps Canvas */}
      <canvas
        ref={canvasRef}
        tabIndex={0}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onMouseDown={handleMouseDown}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full block cursor-crosshair focus:outline-none"
      />

      {crtScanlines && <div className="pointer-events-none fixed inset-0 z-40 crt-scanlines" />}

      {/* Top HUD Strip */}
      {state && (
        <div className="pointer-events-none absolute top-0 inset-x-0 z-20 p-3 flex items-start justify-between gap-4">
          <div className="pointer-events-auto retro-panel px-4 py-2 flex items-center gap-4">
            <div>
              <div className="text-[11px] text-slate-400">
                {mode === 'tutorial'
                  ? 'VOIDROYD · Training Grounds'
                  : state.roomCode
                    ? `Room ${state.roomCode} · First to ${state.targetWins}`
                    : `VOIDROYD · First to ${state.targetWins}`}
              </div>
              <div className="text-sm font-bold text-[#F4F1DE] font-mono-nums">
                {mode === 'tutorial' ? 'Interactive Training' : `Round ${state.round}`}
              </div>
            </div>

            {mode !== 'tutorial' && pvpGraceRemaining > 0 && (
              <>
                <div className="h-7 w-[2px] bg-[#2C354D]" />
                <div>
                  <div className="text-[11px] text-slate-400">PvP Grace</div>
                  <div className="text-sm font-bold font-mono-nums text-[#00E676]">
                    Safe {pvpGraceRemaining}s
                  </div>
                </div>
              </>
            )}

            {mode !== 'tutorial' && (
              <>
                <div className="h-7 w-[2px] bg-[#2C354D]" />
                <div>
                  <div className="text-[11px] text-slate-400">Abyssal Void</div>
                  <div
                    className={`text-sm font-bold font-mono-nums ${
                      state.voidActive ? 'text-[#FF3D5A]' : 'text-[#00E5FF]'
                    }`}
                  >
                    {state.voidActive ? 'RISING UP' : `Rises in ${voidCountdown}s`}
                  </div>
                </div>
              </>
            )}
          </div>

          {mode !== 'tutorial' && (
            <div className="hidden md:flex items-center gap-2 retro-panel px-3 py-1.5">
              {state.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center gap-2 px-2.5 py-1 border ${
                    p.id === localPlayerId
                      ? 'bg-[#FFB000]/15 border-[#FFB000]'
                      : 'border-transparent'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 shrink-0 border border-black"
                    style={{ backgroundColor: p.accentColor }}
                  />
                  <span className="text-xs font-bold text-[#F4F1DE] max-w-[90px] truncate">
                    {p.name}
                  </span>
                  <span className="text-xs font-mono-nums font-bold text-[#FFB000]">
                    {p.roundWins}/{state.targetWins}
                  </span>
                  {!p.alive && <span className="text-[11px] font-bold text-[#FF3D5A]">KO</span>}
                </div>
              ))}
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onClick={() => setShowSettings((v) => !v)}
              title="Settings & Controls"
              className="retro-btn p-2.5 bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#FFB000]" />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="retro-btn p-2.5 bg-[#141824] hover:bg-[#1B2133] text-[#F4F1DE] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#FF3D5A]" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onExit}
              className="retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#F4F1DE] bg-[#141824] hover:bg-[#FF3D5A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>
      )}

      {/* Interactive Training Checklist */}
      {mode === 'tutorial' && localPlayer && (
        <div className="pointer-events-auto absolute top-20 right-3 z-20 w-80 max-w-[calc(100vw-24px)] retro-panel p-4 space-y-3">
          <div className="flex items-center justify-between border-b-2 border-[#2C354D] pb-2">
            <h3 className="text-sm font-bold text-[#F4F1DE]">TRAINING CHECKLIST</h3>
            <span className="text-xs font-mono-nums font-bold text-[#00E5FF]">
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
                <CheckCircle2 className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.built ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Place 3 blocks to bridge toward the right island.
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.attacked ? (
                <CheckCircle2 className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.attacked ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Attack crystals or the dummy, or throw a Bomb.
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.spunRune ? (
                <CheckCircle2 className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.spunRune ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Activate the glowing Rune Shrine (2 Shards) to spin a Rune case.
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.usedAbility ? (
                <CheckCircle2 className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className={tutChecklist.usedAbility ? 'text-slate-400 line-through' : 'text-slate-200'}>
                Cast your Class Ability ({charMeta.abilityName}).
              </span>
            </div>

            <div className="flex items-start gap-2">
              {tutChecklist.triedClassesCount >= 4 ? (
                <CheckCircle2 className="w-4 h-4 text-[#00E676] shrink-0 mt-0.5" />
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

          <div className="text-[11px] text-[#FFB000] bg-[#0B0D14] border border-[#2C354D] px-2.5 py-1.5">
            Need controls? Open Settings (top-right gear).
          </div>

          <div className="pt-2 border-t-2 border-[#2C354D]">
            <div className="text-[11px] font-bold text-slate-400 mb-1.5">SWITCH CLASS LIVE</div>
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
                    className={`retro-btn px-2.5 py-1.5 text-xs font-bold text-left cursor-pointer ${
                      active
                        ? 'bg-[#FFB000] text-[#0B0D14]'
                        : 'bg-[#1B2133] text-[#F4F1DE] hover:bg-[#232B42]'
                    }`}
                  >
                    {info.name}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-300 leading-snug">
              <span className="font-bold text-[#FFB000]">{charMeta.abilityName}:</span>{' '}
              {charMeta.abilityDesc}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 leading-snug">{charMeta.passiveDesc}</p>
          </div>
        </div>
      )}

      {/* Round Start Countdown Banner */}
      {state?.phase === 'COUNTDOWN' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="retro-panel px-10 py-6 text-center">
            <p className="text-xs font-bold text-[#FFB000]">ROUND {state.round}</p>
            <p className="font-display text-5xl font-bold font-mono-nums text-[#F4F1DE] mt-2">
              {Math.max(1, Math.ceil(state.phaseTimer))}
            </p>
          </div>
        </div>
      )}

      {/* CS-Style Rune Case Unlock Spinner */}
      {localPlayer?.activeSpin && <RuneCaseSpinner activeSpin={localPlayer.activeSpin} />}

      {/* Clearer Bottom-Left Player HUD (HP, Armor, Materials, Bomb & Ability Cooldowns) */}
      {localPlayer && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-2 w-[420px] max-w-[calc(100vw-24px)]">
          {groupedRunes.length > 0 && (
            <div className="retro-panel flex flex-wrap gap-2 px-3 py-1.5 text-xs">
              {groupedRunes.map(({ def, count }) => (
                <span key={def.id} style={{ color: def.color }} className="font-bold">
                  {def.name}
                  {count > 1 ? ` x${count}` : ''}
                </span>
              ))}
            </div>
          )}

          <div className="retro-panel p-4 space-y-3">
            {/* Identity + Numeric HP + Armor + Void Grace */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 border border-black shrink-0"
                  style={{ backgroundColor: localPlayer.accentColor }}
                />
                <span className="text-sm font-bold text-[#F4F1DE] truncate">{localPlayer.name}</span>
                <span className="text-xs text-slate-400 shrink-0">· {charMeta.name}</span>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono-nums shrink-0">
                {localPlayer.character === 'cleric' && (
                  <span
                    className={`font-bold ${
                      localPlayer.voidTouches === 0 ? 'text-[#FFB000]' : 'text-slate-500'
                    }`}
                  >
                    Void Grace {localPlayer.voidTouches === 0 ? 'Ready' : 'Used'}
                  </span>
                )}
                {localPlayer.armor > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#00E5FF] font-bold">
                    <Shield className="w-3.5 h-3.5" />
                    {Number.isInteger(localPlayer.armor)
                      ? localPlayer.armor
                      : localPlayer.armor.toFixed(1)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#00E676]">
                  <Heart className="w-4 h-4" />
                  {hpDisplay} / {localPlayer.maxHp} HP
                </span>
              </div>
            </div>

            {/* Large High-Contrast HP Bar */}
            <div className="relative w-full h-3.5 bg-[#0B0D14] border-2 border-[#2C354D] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor:
                    hpPct > 45 ? '#00E676' : hpPct > 22 ? '#FFB000' : '#FF3D5A',
                }}
              />
            </div>

            {/* Clear 4-Tile Materials & Cooldowns Readout */}
            <div className="grid grid-cols-4 gap-2 text-xs">
              {/* Blocks Material */}
              <div className="bg-[#0B0D14] border-2 border-[#2C354D] p-2 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Box className="w-3.5 h-3.5 text-[#FFB000]" /> BLOCKS
                </div>
                <div className="font-mono-nums text-sm font-bold text-[#F4F1DE]">
                  {localPlayer.blocks}
                  <span className="text-[10px] text-slate-500">/{MAX_BLOCKS_CARRY}</span>
                </div>
                <div className="w-full h-1.5 bg-[#141824] overflow-hidden">
                  <div
                    className="h-full bg-[#FFB000]"
                    style={{ width: `${(localPlayer.blocks / MAX_BLOCKS_CARRY) * 100}%` }}
                  />
                </div>
              </div>

              {/* Shards Material */}
              <div className="bg-[#0B0D14] border-2 border-[#2C354D] p-2 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" /> SHARDS
                </div>
                <div className="font-mono-nums text-sm font-bold text-[#00E5FF]">
                  {localPlayer.shards}
                </div>
                <div className="text-[10px] text-slate-500 font-mono-nums">
                  {localPlayer.character === 'merchant'
                    ? `+1 in ${Math.max(1, Math.ceil(7 - localPlayer.shardRegenTimer))}s`
                    : '2 = Spin'}
                </div>
              </div>

              {/* Bomb Cooldown / Charge */}
              <div className="bg-[#0B0D14] border-2 border-[#2C354D] p-2 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Bomb className="w-3.5 h-3.5 text-orange-400" /> BOMB
                </div>
                <div
                  className={`font-mono-nums text-sm font-bold ${
                    localPlayer.bombCharging
                      ? 'text-[#FFB000]'
                      : localPlayer.bombCd <= 0
                        ? 'text-[#00E676]'
                        : 'text-orange-300'
                  }`}
                >
                  {localPlayer.bombCharging
                    ? `HOLD ${Math.round(localPlayer.bombCharge * 100)}%`
                    : localPlayer.bombCd <= 0
                      ? 'READY'
                      : `${localPlayer.bombCd.toFixed(1)}s`}
                </div>
                <div className="w-full h-1.5 bg-[#141824] overflow-hidden">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${
                        localPlayer.bombCharging
                          ? Math.max(8, localPlayer.bombCharge * 100)
                          : bombPct
                      }%`,
                      backgroundColor: localPlayer.bombCharging
                        ? '#FFB000'
                        : localPlayer.bombCd <= 0
                          ? '#00E676'
                          : '#FB923C',
                    }}
                  />
                </div>
              </div>

              {/* Class Ability Cooldown / Active State */}
              <div className="bg-[#0B0D14] border-2 border-[#2C354D] p-2 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1 truncate">
                  <Zap className="w-3.5 h-3.5 text-[#FFB000] shrink-0" />
                  <span className="truncate">{charMeta.abilityName.split(' ')[0]}</span>
                </div>
                <div
                  className="font-mono-nums text-xs font-bold truncate"
                  style={{ color: abilityColor }}
                >
                  {abilityLabel}
                </div>
                <div className="w-full h-1.5 bg-[#141824] overflow-hidden">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${abilityPct}%`,
                      backgroundColor: abilityColor,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-Game Settings & Controls Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05060A]/80 p-4">
          <SettingsPanel
            muted={muted}
            crtScanlines={crtScanlines}
            onToggleMute={toggleMute}
            onToggleCrt={onToggleCrt}
            onClose={() => setShowSettings(false)}
            onLeaveMatch={onExit}
          />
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
