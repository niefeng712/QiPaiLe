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

export function GameCard({ game, statText, selected, onSelect }: GameCardProps) {
  const [glyph, , hexColor] = gameIcon(game.id);
  const isReady = Boolean(game.ready);
  const sub = isReady ? statText : '即将上线';
  const fillColor = isReady ? hexColor : darkenHex(hexColor, 0.55);
  const rimColor = darkenHex(hexColor, isReady ? 0.18 : 0.62);

  return (
    <button
      type="button"
      disabled={!isReady}
      onClick={onSelect}
      className={[
        'group relative flex flex-col items-center justify-between rounded-xl px-2.5 py-2.5 min-h-[126px] transition-all duration-150 select-none',
        isReady
          ? 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0'
          : 'cursor-not-allowed opacity-65',
        selected
          ? 'bg-gradient-to-b from-[#1f559c] to-[#123364] border-2 border-[#ffe066] shadow-[0_0_16px_rgba(255,224,102,0.32)] ring-1 ring-[#f5b935]/50'
          : isReady
            ? 'bg-gradient-to-b from-[#133466]/90 to-[#0b2144]/95 border border-[#2c5c9e]/80 hover:border-[#63a0e8] hover:from-[#194280] hover:to-[#0f2b57]'
            : 'bg-[#091a35]/80 border border-[#1d3b68]/60',
      ].join(' ')}
    >
      {selected && (
        <span className="pointer-events-none absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#ffe066]" />
      )}
      <div className="relative flex items-center justify-center w-14 h-14 mt-0.5">
        <div
          className="absolute inset-0 rounded-full translate-x-[2px] translate-y-[4px]"
          style={{ backgroundColor: 'rgba(0,0,0,0.42)' }}
        />
        <div
          className="relative w-14 h-14 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: rimColor,
            border: selected ? '3px solid #ffe066' : '2px solid rgba(255,255,255,0.65)',
          }}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center -translate-y-[1px]"
            style={{ backgroundColor: fillColor }}
          >
            <span
              className="pointer-events-none absolute top-1.5 left-2.5 w-3 h-3 rounded-full"
              style={{ backgroundColor: 'rgba(255,255,255,0.22)' }}
            />
            {glyph === '🚜' ? (
              <TractorIcon size={32} className="drop-shadow" />
            ) : (
              <span
                className={`font-bold text-white drop-shadow ${
                  glyph.length === 1 ? 'text-2xl' : 'text-xl'
                }`}
              >
                {glyph}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="w-full text-center mt-2">
        <div
          className={`text-[16px] md:text-[17px] font-bold leading-tight truncate ${
            isReady ? (selected ? 'text-[#ffe066]' : 'text-white') : 'text-white/45'
          }`}
        >
          {game.name}
        </div>
        <div
          className={`text-[12px] leading-tight mt-1 truncate tabular-nums ${
            isReady ? 'text-[#9ec7ff]' : 'text-white/40'
          }`}
        >
          {sub}
        </div>
      </div>
    </button>
  );
}

