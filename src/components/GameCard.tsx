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
        'group relative flex flex-col items-center justify-between rounded-2xl px-2 py-3 min-h-[132px] transition-all duration-150 select-none',
        isReady
          ? 'cursor-pointer hover:scale-[1.04] active:scale-[0.98]'
          : 'cursor-not-allowed opacity-70',
        selected
          ? 'bg-amber-400/20 border-[3px] border-[#ffd54f] shadow-[0_0_16px_rgba(255,213,79,0.28)]'
          : isReady
            ? 'bg-black/30 border border-white/10 hover:bg-white/10 hover:border-white/35'
            : 'bg-black/20 border border-white/5',
      ].join(' ')}
    >
      <div className="relative flex items-center justify-center w-14 h-14 mt-0.5">
        <div
          className="absolute inset-0 rounded-full translate-x-[2px] translate-y-[4px]"
          style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}
        />
        <div
          className="relative w-14 h-14 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: rimColor,
            border: selected ? '3px solid #ffd54f' : '1.5px solid rgba(255,255,255,0.55)',
          }}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center -translate-y-[1px]"
            style={{ backgroundColor: fillColor }}
          >
            <span
              className="pointer-events-none absolute top-1.5 left-2.5 w-3 h-3 rounded-full"
              style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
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
          className={`text-[18px] font-semibold leading-tight truncate ${
            isReady ? 'text-white' : 'text-white/45'
          }`}
        >
          {game.name}
        </div>
        <div
          className={`text-[12.5px] leading-tight mt-1 truncate ${
            isReady ? 'text-[#ffe066]' : 'text-white/40'
          }`}
        >
          {sub}
        </div>
      </div>
    </button>
  );
}
