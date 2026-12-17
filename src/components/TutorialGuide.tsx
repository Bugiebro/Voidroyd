import React, { useState } from 'react';
import { BookOpen, Hammer, Sparkles, Users, Play } from 'lucide-react';
import { CHARACTER_CARDS } from '../data/characters.ts';

type TutorialTab = 'building' | 'runes' | 'classes';

interface TutorialGuideProps {
  onStartInteractiveTutorial: () => void;
}

export const TutorialGuide: React.FC<TutorialGuideProps> = ({
  onStartInteractiveTutorial,
}) => {
  const [tab, setTab] = useState<TutorialTab>('building');

  return (
    <section id="tutorial" className="max-w-[1200px] mx-auto px-6 py-12 border-t border-white/10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-50 tracking-tight">
            New Player Tutorial
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Learn how to bridge across islands, spin Rune abilities, and master all four classes.
          </p>
        </div>

        <button
          onClick={onStartInteractiveTutorial}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          Launch Training Grounds
        </button>
      </div>

      {/* Tabbed Controls */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#111B30] border border-white/10 rounded-xl mb-6">
        <button
          onClick={() => setTab('building')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'building'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:text-slate-50'
          }`}
        >
          <Hammer className="w-3.5 h-3.5" />
          Building & Combat
        </button>
        <button
          onClick={() => setTab('runes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'runes'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:text-slate-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Runes & Rising Void
        </button>
        <button
          onClick={() => setTab('classes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'classes'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:text-slate-50'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          All 4 Classes
        </button>
      </div>

      {tab === 'building' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-400">01. Build Sky Bridges</div>
            <h3 className="text-lg font-bold text-slate-50">Place Blocks Anywhere in Reach</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Aim your mouse and press <span className="font-mono-nums text-slate-100">Right Click</span> (or{' '}
              <span className="font-mono-nums text-slate-100">K</span>) to place a block on the highlighted
              ghost tile. Jump and place directly beneath your feet to climb straight up.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Every block is destructible—player blocks break in 2 hits, and island grass/stone can be chipped away too.
            </p>
          </div>

          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-400">02. Knockback Punch</div>
            <h3 className="text-lg font-bold text-slate-50">1 Damage + Heavy Launch</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Press <span className="font-mono-nums text-slate-100">Left Click</span> (or{' '}
              <span className="font-mono-nums text-slate-100">J</span>) to punch toward your cursor.
              Standard punches deal <span className="font-semibold text-slate-100">1 HP</span> damage and
              launch opponents across ledges or into the Void.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Everyone starts each round with 12 Hitpoints. You can also punch blocks to sever enemy bridges.
            </p>
          </div>

          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-400">03. Throw Bombs</div>
            <h3 className="text-lg font-bold text-slate-50">Shatter Platforms at Range</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Press <span className="font-mono-nums text-slate-100">Shift</span> (or{' '}
              <span className="font-mono-nums text-slate-100">G</span>) to lob an explosive bomb. Bombs
              deal <span className="font-semibold text-slate-100">2 HP</span> area damage and blow holes
              through island platforms and bridges.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Upgrade bombs with Demolition Fuse runes for larger blasts and faster cooldowns.
            </p>
          </div>
        </div>
      )}

      {tab === 'runes' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-cyan-400">01. Break Cyan Crystals</div>
            <h3 className="text-lg font-bold text-slate-50">Gather Shards & Blocks</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Outer islands hold glowing cyan crystal blocks. Punch or bomb them to drop{' '}
              <span className="font-semibold text-cyan-300">Rune Shards (+2)</span> and{' '}
              <span className="font-semibold text-slate-100">Building Blocks (+3)</span>.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              You only need 2 Shards for each Rune Shrine spin.
            </p>
          </div>

          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-cyan-400">02. Spin Rune Shrines</div>
            <h3 className="text-lg font-bold text-slate-50">Keep Abilities Across Rounds</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Stand next to a glowing Shrine and press <span className="font-mono-nums text-slate-100">E</span> (or{' '}
              <span className="font-mono-nums text-slate-100">F</span>) to roll a Rune upgrade—like Vital Heart
              (+3 Max HP), Regen Aura, Titan Knuckles, or Phoenix Feather.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Every Rune you unlock stays with you into Round 2, 3, 4, and 5 until one fighter hits 5 round wins.
            </p>
          </div>

          <div className="bg-[#111B30] border border-white/10 rounded-xl p-5 space-y-2.5">
            <div className="text-xs font-semibold text-violet-400">03. Outclimb the Rising Void</div>
            <h3 className="text-lg font-bold text-slate-50">Climb Higher at 15 Seconds</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Fifteen seconds into every round, the Abyssal Void begins rising from below. New
              floating islands with fresh Crystals and Rune Shrines continuously generate higher up.
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Use jumps and upward block pillars to stay above the Void while knocking rivals down into it.
            </p>
          </div>
        </div>
      )}

      {tab === 'classes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CHARACTER_CARDS.map((char) => (
            <div
              key={char.id}
              className="bg-[#111B30] border border-white/10 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center gap-3 p-4 border-b border-white/10 bg-[#162138]">
                <img
                  src={char.portraitUrl}
                  alt={char.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover shrink-0 bg-slate-800"
                />
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-slate-50">{char.name}</h3>
                  <p className="text-xs text-slate-400 truncate">{char.role}</p>
                </div>
              </div>
              <div className="p-4 space-y-2.5 text-xs flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div>
                    <span className="font-semibold text-amber-400">Q · {char.abilityName}: </span>
                    <span className="text-slate-200">{char.abilityDesc}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-cyan-300">Trait: </span>
                    <span className="text-slate-300">{char.passiveDesc}</span>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-white/5 flex items-center justify-between font-mono-nums text-slate-400">
                  <span>{char.baseHp} HP</span>
                  <span>{char.baseJumps} Jumps</span>
                  <span>{char.startBlocks} Blks</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 bg-[#111B30] border border-white/10 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <BookOpen className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            Want hands-on practice? Switch freely between all 4 classes, test Rune spins, and punch a
            Target Dummy in Training Grounds.
          </span>
        </div>
        <button
          onClick={onStartInteractiveTutorial}
          className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Try Training Grounds
        </button>
      </div>
    </section>
  );
};
