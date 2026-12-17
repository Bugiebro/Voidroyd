import React from 'react';
import type { CharacterId } from '../game/types.ts';

interface RetroCharacterSpriteProps {
  character: CharacterId;
  size?: number;
  className?: string;
}

export const RetroCharacterSprite: React.FC<RetroCharacterSpriteProps> = ({
  character,
  size = 72,
  className = '',
}) => {
  if (character === 'cleric') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className={className}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {/* Halo */}
        <rect x="10" y="2" width="12" height="2" fill="#FFB000" />
        <rect x="9" y="3" width="2" height="2" fill="#FFD166" />
        <rect x="21" y="3" width="2" height="2" fill="#FFD166" />
        {/* Head */}
        <rect x="11" y="6" width="10" height="8" fill="#FDE68A" />
        <rect x="10" y="6" width="12" height="3" fill="#E2E8F0" />
        <rect x="13" y="10" width="2" height="2" fill="#0B0D14" />
        <rect x="17" y="10" width="2" height="2" fill="#0B0D14" />
        {/* Robe */}
        <rect x="9" y="14" width="14" height="11" fill="#F8FAFC" />
        <rect x="14" y="14" width="4" height="11" fill="#FFB000" />
        <rect x="12" y="17" width="8" height="2" fill="#FFB000" />
        {/* Staff / Mace */}
        <rect x="25" y="7" width="2" height="19" fill="#94A3B8" />
        <rect x="23" y="5" width="6" height="4" fill="#FFB000" />
        <rect x="25" y="6" width="2" height="2" fill="#FFFBEB" />
        {/* Boots */}
        <rect x="10" y="25" width="4" height="4" fill="#334155" />
        <rect x="18" y="25" width="4" height="4" fill="#334155" />
      </svg>
    );
  }

  if (character === 'knight') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className={className}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {/* Crest */}
        <rect x="14" y="2" width="4" height="4" fill="#00E5FF" />
        {/* Helm */}
        <rect x="10" y="6" width="12" height="9" fill="#60A5FA" />
        <rect x="11" y="10" width="10" height="2" fill="#0B0D14" />
        <rect x="14" y="10" width="2" height="2" fill="#00E5FF" />
        <rect x="18" y="10" width="2" height="2" fill="#00E5FF" />
        {/* Armor Torso */}
        <rect x="9" y="15" width="14" height="10" fill="#2563EB" />
        <rect x="11" y="17" width="10" height="4" fill="#93C5FD" />
        {/* Kite Shield */}
        <rect x="3" y="13" width="7" height="10" fill="#CBD5E1" />
        <rect x="4" y="14" width="5" height="7" fill="#3B82F6" />
        <rect x="5" y="23" width="3" height="2" fill="#CBD5E1" />
        {/* Sword */}
        <rect x="24" y="8" width="2" height="13" fill="#E2E8F0" />
        <rect x="22" y="18" width="6" height="2" fill="#FFB000" />
        {/* Boots */}
        <rect x="10" y="25" width="4" height="4" fill="#1E293B" />
        <rect x="18" y="25" width="4" height="4" fill="#1E293B" />
      </svg>
    );
  }

  if (character === 'merchant') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className={className}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {/* Hat / Hood */}
        <rect x="8" y="4" width="16" height="4" fill="#047857" />
        <rect x="11" y="2" width="10" height="3" fill="#10B981" />
        {/* Face + Goggles */}
        <rect x="11" y="8" width="10" height="7" fill="#FDE68A" />
        <rect x="10" y="9" width="12" height="3" fill="#B45309" />
        <rect x="12" y="9" width="3" height="3" fill="#00E5FF" />
        <rect x="17" y="9" width="3" height="3" fill="#00E5FF" />
        {/* Coat */}
        <rect x="9" y="15" width="14" height="10" fill="#10B981" />
        <rect x="14" y="15" width="4" height="10" fill="#FFB000" />
        {/* Coin Satchel & Rune */}
        <rect x="4" y="16" width="5" height="7" fill="#D97706" />
        <rect x="5" y="18" width="3" height="3" fill="#FDE047" />
        <rect x="24" y="13" width="4" height="4" fill="#00E5FF" />
        {/* Boots */}
        <rect x="10" y="25" width="4" height="4" fill="#451A03" />
        <rect x="18" y="25" width="4" height="4" fill="#451A03" />
      </svg>
    );
  }

  // Scout
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Feather */}
      <rect x="6" y="2" width="4" height="2" fill="#F8FAFC" />
      <rect x="8" y="4" width="3" height="2" fill="#CBD5E1" />
      {/* Hood */}
      <rect x="10" y="5" width="12" height="10" fill="#DC2626" />
      <rect x="12" y="9" width="8" height="5" fill="#FDE68A" />
      <rect x="13" y="10" width="2" height="2" fill="#0B0D14" />
      <rect x="17" y="10" width="2" height="2" fill="#0B0D14" />
      {/* Agile Scarf & Tunic */}
      <rect x="7" y="15" width="17" height="3" fill="#EF4444" />
      <rect x="5" y="17" width="5" height="6" fill="#991B1B" />
      <rect x="10" y="18" width="12" height="7" fill="#334155" />
      <rect x="12" y="20" width="8" height="2" fill="#FCA5A5" />
      {/* Winged Boots */}
      <rect x="9" y="25" width="5" height="4" fill="#EF4444" />
      <rect x="18" y="25" width="5" height="4" fill="#EF4444" />
      <rect x="7" y="26" width="2" height="2" fill="#F8FAFC" />
      <rect x="23" y="26" width="2" height="2" fill="#F8FAFC" />
    </svg>
  );
};
