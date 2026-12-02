import { gameIcon } from '../shared/GameRegistry';
import type { GameDefinition } from '../shared/types';
import { TractorIcon } from './TractorIcon';

interface GameCardProps {
  game: GameDefinition;
  statText: string;
  selected: boolean;
  onSelect: () => void;
}

function darkenHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `rgb(${r}, ${g}, ${b})`;
}

function lightenHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.round(((num >> 16) & 255) + (255 - ((num >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 255) + (255 - ((num >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((num & 255) + (255 - (num & 255)) * amount));
  return `rgb(${r}, ${g}, ${b})`;
}

export function GameCard({ game, statText, selected, onSelect }: GameCardProps) {
  const [glyph, , hexColor] = gameIcon(game.id);
  const isReady = Boolean(game.ready);
  const sub = isReady ? statText : '即将上线';
  const fillLight = isReady ? lightenHex(hexColor, 0.25) : darkenHex(hexColor, 0.42);
  const fillColor = isReady ? hexColor : darkenHex(hexColor, 0.55);
  const rimColor = darkenHex(hexColor, isReady ? 0.28 : 0.68);

  return (
    <button
      type="button"
      disabled={!isReady}
      onClick={onSelect}
      className={[
        'qpl-game-card group relative flex flex-col items-center justify-between rounded-xl px-2.5 py-3 min-h-[128px] transition-all duration-150 select-none overflow-hidden',
        isReady
          ? 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0'
          : 'cursor-not-allowed opacity-65',
        selected
          ? 'bg-gradient-to-b from-[#2058a6] via-[#174382] to-[#0f2b56] border-2 border-[#ffe066] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_20px_rgba(255,224,102,0.34)]'
          : isReady
            ? 'bg-gradient-to-b from-[#143970]/92 to-[#0b2144]/95 border border-[#3267b0]/75 hover:border-[#74b0f6] hover:from-[#1b4a90] hover:to-[#0f2c59] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_14px_rgba(0,0,0,0.32)]'
            : 'bg-[#091a35]/80 border border-[#1d3b68]/60',
      ].join(' ')}
    >
      {/* Subtle top-edge gloss sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
      />

      <div className="qpl-game-card-badge relative flex items-center justify-center w-14 h-14 mt-0.5 shrink-0">
        <div
          className="absolute inset-0 rounded-full translate-x-[1px] translate-y-[4px]"
          style={{ backgroundColor: 'rgba(0,0,0,0.48)' }}
        />
        <div
          className="relative w-full h-full rounded-full flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.04]"
          style={{
            background: selected
              ? 'linear-gradient(145deg, #fff1a8 0%, #f3b62d 50%, #996300 100%)'
              : `linear-gradient(145deg, rgba(255,255,255,0.55) 0%, ${rimColor} 58%, rgba(0,0,0,0.65) 100%)`,
            padding: selected ? '3px' : '2px',
          }}
        >
          <div
            className="relative w-full h-full rounded-full flex items-center justify-center overflow-hidden"
            style={{
              background: `radial-gradient(circle at 32% 28%, ${fillLight} 0%, ${fillColor} 65%, ${rimColor} 100%)`,
              boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.28), inset 0 -3px 5px rgba(0,0,0,0.35)',
            }}
          >
            <span
              className="pointer-events-none absolute -top-2 left-1 right-1 h-5 rounded-full opacity-30"
              style={{ background: 'linear-gradient(180deg, #ffffff 0%, transparent 100%)' }}
            />
            {glyph === '🚜' ? (
              <TractorIcon size={28} className="drop-shadow" />
            ) : (
              <span
                className={`font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] ${
                  glyph.length === 1 ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
                }`}
              >
                {glyph}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="w-full text-center mt-1.5">
        <div
          className={`qpl-game-card-title text-[15px] md:text-[16px] font-bold leading-tight truncate ${
            isReady ? (selected ? 'text-[#ffe066]' : 'text-white') : 'text-white/45'
          }`}
        >
          {game.name}
        </div>
        <div
          className={`qpl-game-card-sub text-[12px] leading-tight mt-1 truncate tabular-nums ${
            isReady ? 'text-[#9ec7ff]' : 'text-white/40'
          }`}
        >
          {sub}
        </div>
      </div>
    </button>
  );
}
