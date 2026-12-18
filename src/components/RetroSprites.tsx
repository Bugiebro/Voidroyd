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
        {/* Radiant Halo */}
        <rect x="10" y="1" width="12" height="2" fill="#FFB000" />
        <rect x="8" y="2" width="2" height="2" fill="#FFE082" />
        <rect x="22" y="2" width="2" height="2" fill="#FFE082" />
        <rect x="15" y="0" width="2" height="1" fill="#FFFBEB" />

        {/* Hood / Head Silhouette */}
        <rect x="9" y="5" width="14" height="10" fill="#0B0D14" />
        <rect x="10" y="6" width="12" height="3" fill="#E2E8F0" />
        <rect x="11" y="7" width="10" height="1" fill="#FFB000" />
        <rect x="11" y="9" width="10" height="5" fill="#FDE68A" />
        <rect x="12" y="10" width="2" height="2" fill="#0B0D14" />
        <rect x="18" y="10" width="2" height="2" fill="#0B0D14" />
        <rect x="13" y="10" width="1" height="1" fill="#00E5FF" />
        <rect x="19" y="10" width="1" height="1" fill="#00E5FF" />

        {/* Vestments & Gold Mantle */}
        <rect x="8" y="14" width="16" height="12" fill="#0B0D14" />
        <rect x="9" y="15" width="14" height="10" fill="#F8FAFC" />
        <rect x="9" y="15" width="14" height="3" fill="#CBD5E1" />
        <rect x="14" y="15" width="4" height="10" fill="#FFB000" />
        <rect x="11" y="18" width="10" height="2" fill="#FFB000" />
        <rect x="15" y="18" width="2" height="2" fill="#FFFBEB" />

        {/* Sun Staff */}
        <rect x="25" y="3" width="4" height="24" fill="#0B0D14" />
        <rect x="26" y="9" width="2" height="17" fill="#94A3B8" />
        <rect x="24" y="4" width="6" height="6" fill="#FFB000" />
        <rect x="25" y="5" width="4" height="4" fill="#FFE082" />
        <rect x="26" y="6" width="2" height="2" fill="#00E5FF" />

        {/* Boots */}
        <rect x="9" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="17" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="10" y="26" width="4" height="3" fill="#475569" />
        <rect x="18" y="26" width="4" height="3" fill="#475569" />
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
        {/* Plumed Crest */}
        <rect x="13" y="1" width="6" height="5" fill="#0B0D14" />
        <rect x="14" y="2" width="4" height="4" fill="#00E5FF" />
        <rect x="12" y="2" width="2" height="2" fill="#60A5FA" />

        {/* Greathelm */}
        <rect x="9" y="5" width="14" height="11" fill="#0B0D14" />
        <rect x="10" y="6" width="12" height="9" fill="#60A5FA" />
        <rect x="10" y="6" width="6" height="4" fill="#93C5FD" />
        <rect x="11" y="10" width="10" height="3" fill="#0B0D14" />
        <rect x="13" y="11" width="2" height="1" fill="#00E5FF" />
        <rect x="17" y="11" width="2" height="1" fill="#00E5FF" />

        {/* Pauldrons & Cuirass */}
        <rect x="7" y="15" width="18" height="11" fill="#0B0D14" />
        <rect x="8" y="16" width="16" height="9" fill="#2563EB" />
        <rect x="8" y="15" width="4" height="4" fill="#93C5FD" />
        <rect x="20" y="15" width="4" height="4" fill="#93C5FD" />
        <rect x="12" y="17" width="8" height="5" fill="#3B82F6" />
        <rect x="14" y="18" width="4" height="3" fill="#FFB000" />

        {/* Detailed Kite Shield */}
        <rect x="1" y="13" width="9" height="13" fill="#0B0D14" />
        <rect x="2" y="14" width="7" height="9" fill="#E2E8F0" />
        <rect x="3" y="15" width="5" height="7" fill="#1D4ED8" />
        <rect x="5" y="16" width="1" height="5" fill="#FFB000" />
        <rect x="4" y="18" width="3" height="1" fill="#FFB000" />
        <rect x="4" y="23" width="3" height="2" fill="#E2E8F0" />

        {/* Broadsword */}
        <rect x="25" y="6" width="4" height="17" fill="#0B0D14" />
        <rect x="26" y="7" width="2" height="11" fill="#F8FAFC" />
        <rect x="24" y="18" width="6" height="2" fill="#FFB000" />
        <rect x="26" y="20" width="2" height="2" fill="#94A3B8" />

        {/* Armored Greaves */}
        <rect x="9" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="17" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="10" y="26" width="4" height="3" fill="#64748B" />
        <rect x="18" y="26" width="4" height="3" fill="#64748B" />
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
        {/* Feathered Cap */}
        <rect x="6" y="2" width="3" height="3" fill="#FFB000" />
        <rect x="7" y="4" width="18" height="5" fill="#0B0D14" />
        <rect x="10" y="2" width="12" height="3" fill="#059669" />
        <rect x="8" y="5" width="16" height="3" fill="#10B981" />
        <rect x="9" y="7" width="14" height="1" fill="#FFB000" />

        {/* Face + Brass Goggles */}
        <rect x="10" y="8" width="12" height="7" fill="#0B0D14" />
        <rect x="11" y="8" width="10" height="6" fill="#FDE68A" />
        <rect x="10" y="9" width="12" height="3" fill="#B45309" />
        <rect x="11" y="9" width="4" height="3" fill="#00E5FF" />
        <rect x="17" y="9" width="4" height="3" fill="#00E5FF" />
        <rect x="12" y="10" width="1" height="1" fill="#FFFFFF" />
        <rect x="18" y="10" width="1" height="1" fill="#FFFFFF" />

        {/* Emerald Coat & Gold Sash */}
        <rect x="8" y="14" width="16" height="12" fill="#0B0D14" />
        <rect x="9" y="15" width="14" height="10" fill="#10B981" />
        <rect x="9" y="15" width="4" height="10" fill="#047857" />
        <rect x="14" y="15" width="4" height="10" fill="#FFB000" />
        <rect x="10" y="19" width="12" height="2" fill="#78350F" />
        <rect x="15" y="19" width="2" height="2" fill="#FDE047" />

        {/* Satchel & Floating Crystal Shard */}
        <rect x="2" y="16" width="6" height="8" fill="#0B0D14" />
        <rect x="3" y="17" width="4" height="6" fill="#D97706" />
        <rect x="4" y="18" width="2" height="2" fill="#FDE047" />
        <rect x="25" y="10" width="6" height="8" fill="#0B0D14" />
        <rect x="27" y="11" width="2" height="6" fill="#00E5FF" />
        <rect x="26" y="13" width="4" height="2" fill="#A5F3FC" />

        {/* Boots */}
        <rect x="9" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="17" y="25" width="6" height="5" fill="#0B0D14" />
        <rect x="10" y="26" width="4" height="3" fill="#78350F" />
        <rect x="18" y="26" width="4" height="3" fill="#78350F" />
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
      {/* Plume */}
      <rect x="4" y="1" width="6" height="4" fill="#0B0D14" />
      <rect x="5" y="2" width="4" height="2" fill="#F8FAFC" />
      <rect x="7" y="3" width="3" height="2" fill="#CBD5E1" />

      {/* Crimson Cowl */}
      <rect x="9" y="4" width="14" height="11" fill="#0B0D14" />
      <rect x="10" y="5" width="12" height="9" fill="#DC2626" />
      <rect x="12" y="9" width="8" height="5" fill="#FDE68A" />
      <rect x="13" y="10" width="2" height="2" fill="#0B0D14" />
      <rect x="17" y="10" width="2" height="2" fill="#0B0D14" />

      {/* Flowing Scarf & Tactical Tunic */}
      <rect x="3" y="15" width="21" height="11" fill="#0B0D14" />
      <rect x="4" y="16" width="5" height="6" fill="#991B1B" />
      <rect x="7" y="15" width="16" height="3" fill="#EF4444" />
      <rect x="10" y="18" width="12" height="7" fill="#334155" />
      <rect x="11" y="19" width="10" height="2" fill="#FCA5A5" />
      <rect x="14" y="18" width="4" height="7" fill="#1E293B" />

      {/* Twin Daggers */}
      <rect x="24" y="12" width="5" height="9" fill="#0B0D14" />
      <rect x="25" y="13" width="2" height="5" fill="#E2E8F0" />
      <rect x="25" y="18" width="3" height="2" fill="#EF4444" />

      {/* Winged Boots */}
      <rect x="6" y="25" width="9" height="5" fill="#0B0D14" />
      <rect x="17" y="25" width="9" height="5" fill="#0B0D14" />
      <rect x="9" y="26" width="5" height="3" fill="#EF4444" />
      <rect x="18" y="26" width="5" height="3" fill="#EF4444" />
      <rect x="7" y="26" width="2" height="2" fill="#F8FAFC" />
      <rect x="23" y="26" width="2" height="2" fill="#F8FAFC" />
    </svg>
  );
};
