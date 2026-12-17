import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ActiveRuneSpin, RuneDef } from '../game/types.ts';
import { RUNE_LIST, RUNES } from '../game/runes.ts';
import { soundEngine } from '../lib/audio.ts';

interface RuneCaseSpinnerProps {
  activeSpin: ActiveRuneSpin;
}

const CARD_WIDTH = 126;
const CARD_GAP = 8;
const STEP_PX = CARD_WIDTH + CARD_GAP;
const WIN_INDEX = 26;
const TOTAL_ITEMS = 33;
const SPIN_DURATION_MS = 2350;

function rarityTheme(rarity: RuneDef['rarity']) {
  if (rarity === 'legendary') {
    return {
      border: '#FFB000',
      bg: '#2A1D06',
      label: 'LEGENDARY',
    };
  }
  if (rarity === 'rare') {
    return {
      border: '#A855F7',
      bg: '#201033',
      label: 'RARE',
    };
  }
  return {
    border: '#00E5FF',
    bg: '#0D2230',
    label: 'COMMON',
  };
}

export const RuneCaseSpinner: React.FC<RuneCaseSpinnerProps> = ({ activeSpin }) => {
  const wonRune = RUNES[activeSpin.runeId];
  const [offsetPx, setOffsetPx] = useState(0);
  const [landed, setLanded] = useState(false);
  const lastTickIdxRef = useRef(-1);

  // Build deterministic reel items whenever a new spin sequence starts
  const reel = useMemo(() => {
    const items: RuneDef[] = [];
    const seedBase = activeSpin.seq ?? Math.floor(Math.random() * 10000);
    for (let i = 0; i < TOTAL_ITEMS; i++) {
      if (i === WIN_INDEX) {
        items.push(wonRune);
      } else {
        const pick = RUNE_LIST[(seedBase + i * 7 + (i % 3) * 5) % RUNE_LIST.length];
        items.push(pick);
      }
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpin.seq, activeSpin.runeId]);

  useEffect(() => {
    setLanded(false);
    setOffsetPx(0);
    lastTickIdxRef.current = -1;

    // Slight sub-tile offset so the needle lands organically inside the winning tile
    const jitter = ((activeSpin.seq ?? 3) % 24) - 12;
    const targetOffset = WIN_INDEX * STEP_PX + jitter;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / SPIN_DURATION_MS);
      // Ease-out quartic deceleration like a CS case roll
      const eased = 1 - Math.pow(1 - t, 4);
      const cur = targetOffset * eased;
      setOffsetPx(cur);

      const currentSlot = Math.floor((cur + CARD_WIDTH / 2) / STEP_PX);
      if (currentSlot > lastTickIdxRef.current && t < 0.99) {
        lastTickIdxRef.current = currentSlot;
        soundEngine.playCaseTick();
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setLanded(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeSpin.seq, activeSpin.runeId]);

  const winTheme = rarityTheme(wonRune.rarity);

  return (
    <div className="pointer-events-none fixed top-16 inset-x-0 z-30 flex flex-col items-center px-4">
      <div className="w-full max-w-[540px] bg-[#0B0D14]/95 border-2 border-[#2C354D] shadow-[6px_6px_0px_#05060A] p-3">
        <div className="flex items-center justify-between text-[11px] mb-2">
          <span className="font-display text-amber-400 tracking-wide">RUNE CASE SPIN</span>
          <span className="text-slate-400 font-mono-nums">
            {landed ? 'UNLOCKED' : 'ROLLING...'}
          </span>
        </div>

        {/* Viewport Window */}
        <div className="relative h-24 overflow-hidden bg-[#07090F] border-2 border-[#1E2638]">
          {/* Center Needle */}
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-[#FFB000] z-20 shadow-[0_0_8px_#FFB000]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-[#FFB000] z-20" />

          {/* Moving Strip */}
          <div
            className="absolute top-2 left-1/2 flex items-center"
            style={{
              gap: `${CARD_GAP}px`,
              transform: `translateX(${-offsetPx - CARD_WIDTH / 2}px)`,
            }}
          >
            {reel.map((item, idx) => {
              const theme = rarityTheme(item.rarity);
              const isWinner = landed && idx === WIN_INDEX;
              return (
                <div
                  key={`${item.id}_${idx}`}
                  style={{
                    width: `${CARD_WIDTH}px`,
                    backgroundColor: theme.bg,
                    borderColor: isWinner ? '#FFFFFF' : theme.border,
                  }}
                  className={`h-20 shrink-0 border-2 p-2 flex flex-col justify-between transition-colors ${
                    isWinner ? 'brightness-125' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[9px] font-bold tracking-wider"
                      style={{ color: theme.border }}
                    >
                      {theme.label}
                    </span>
                    <span
                      className="w-2.5 h-2.5 border border-black"
                      style={{ backgroundColor: item.color }}
                    />
                  </div>
                  <div className="text-xs font-bold text-slate-100 leading-tight truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {item.shortDesc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Result Footer */}
        <div
          className="mt-2 px-3 py-1.5 border flex items-center justify-between gap-3 text-xs transition-opacity duration-200"
          style={{
            borderColor: landed ? winTheme.border : '#1E2638',
            backgroundColor: landed ? winTheme.bg : '#0F131E',
            opacity: landed ? 1 : 0.65,
          }}
        >
          <span className="font-bold truncate" style={{ color: landed ? wonRune.color : '#94A3B8' }}>
            {landed ? `UNLOCKED: ${wonRune.name}` : 'Spinning Rune Case...'}
          </span>
          <span className="text-[11px] text-slate-200 truncate">
            {landed ? wonRune.shortDesc : 'Good luck'}
          </span>
        </div>
      </div>
    </div>
  );
};
