import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import type { PokerViewProps } from './DoudizhuView';
import { CartoonAvatar, avatarSeedForSeat } from './avatarCanvas';
import { useHiDpiCanvas } from './useCanvas';

export function minesweeperStatusText(s: Record<string, unknown>): string {
  const ev = String(s.event ?? '');
  if (s.over) return ev;
  return `剩余地雷 ${Number(s.mines_left ?? 0)} ｜ 用时 ${Number(s.elapsed ?? 0)}s ｜ ${ev}`;
}

const NUM_COLORS = ['', '#0000ff', '#008000', '#ff0000', '#000080', '#800000', '#008080', '#000000', '#808080'];

// Classic 7-segment bitmask: a(top), b(top-right), c(bot-right), d(bot), e(bot-left), f(top-left), g(mid)
const SEG_DIGITS: Record<string, number> = {
  '0': 0b1111110,
  '1': 0b0110000,
  '2': 0b1101101,
  '3': 0b1111001,
  '4': 0b0110011,
  '5': 0b1011011,
  '6': 0b1011111,
  '7': 0b1110000,
  '8': 0b1111111,
  '9': 0b1111011,
  '-': 0b0000001,
  ' ': 0b0000000,
};

const SevenSegDigit: React.FC<{ ch: string }> = ({ ch }) => {
  const mask = SEG_DIGITS[ch] ?? 0;
  const on = '#ff1a1a';
  const off = '#3d0404';
  const col = (bit: number) => ((mask >> bit) & 1 ? on : off);
  return (
    <svg width="15" height="26" viewBox="0 0 15 26" className="block">
      {/* a */}
      <polygon points="2,1 13,1 11,3.5 4,3.5" fill={col(6)} />
      {/* b */}
      <polygon points="13.5,1.5 13.5,12.2 11.2,10.5 11.2,3.8" fill={col(5)} />
      {/* c */}
      <polygon points="13.5,13.8 13.5,24.5 11.2,22.2 11.2,15.5" fill={col(4)} />
      {/* d */}
      <polygon points="2,25 13,25 11,22.5 4,22.5" fill={col(3)} />
      {/* e */}
      <polygon points="1.5,13.8 1.5,24.5 3.8,22.2 3.8,15.5" fill={col(2)} />
      {/* f */}
      <polygon points="1.5,1.5 1.5,12.2 3.8,10.5 3.8,3.8" fill={col(1)} />
      {/* g */}
      <polygon points="2.2,13 4,11.4 11,11.4 12.8,13 11,14.6 4,14.6" fill={col(0)} />
    </svg>
  );
};

const SevenSegDisplay: React.FC<{ value: number }> = ({ value }) => {
  const clamped = Math.max(-99, Math.min(999, Math.trunc(value)));
  const str =
    clamped < 0
      ? `-${String(Math.abs(clamped)).padStart(2, '0')}`
      : String(clamped).padStart(3, '0');
  return (
    <div
      className="flex items-center gap-[3px] px-1.5 py-1 bg-black select-none"
      style={{
        borderTop: '2px solid #808080',
        borderLeft: '2px solid #808080',
        borderRight: '2px solid #ffffff',
        borderBottom: '2px solid #ffffff',
      }}
    >
      {str.split('').map((ch, idx) => (
        <SevenSegDigit key={idx} ch={ch} />
      ))}
    </div>
  );
};

const SmileyIcon: React.FC<{ mood: 'normal' | 'press' | 'won' | 'dead' }> = ({ mood }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" className="block">
    <circle cx="12" cy="12" r="10" fill="#ffff00" stroke="#000000" strokeWidth="1.4" />
    {mood === 'dead' ? (
      <>
        <path d="M7 7.5 L10 10.5 M10 7.5 L7 10.5" stroke="#000000" strokeWidth="1.5" />
        <path d="M14 7.5 L17 10.5 M17 7.5 L14 10.5" stroke="#000000" strokeWidth="1.5" />
        <path d="M7.5 17 Q12 13.5 16.5 17" fill="none" stroke="#000000" strokeWidth="1.5" />
      </>
    ) : mood === 'won' ? (
      <>
        <rect x="6" y="7.5" width="5.2" height="4" rx="0.8" fill="#000000" />
        <rect x="12.8" y="7.5" width="5.2" height="4" rx="0.8" fill="#000000" />
        <line x1="5" y1="9" x2="19" y2="9" stroke="#000000" strokeWidth="1.4" />
        <path d="M7.5 14.8 Q12 18.5 16.5 14.8" fill="none" stroke="#000000" strokeWidth="1.5" />
      </>
    ) : mood === 'press' ? (
      <>
        <circle cx="8.5" cy="9.2" r="1.4" fill="#000000" />
        <circle cx="15.5" cy="9.2" r="1.4" fill="#000000" />
        <circle cx="12" cy="15.5" r="2.3" fill="#000000" />
      </>
    ) : (
      <>
        <circle cx="8.5" cy="9.2" r="1.4" fill="#000000" />
        <circle cx="15.5" cy="9.2" r="1.4" fill="#000000" />
        <path d="M7.5 14.5 Q12 18.2 16.5 14.5" fill="none" stroke="#000000" strokeWidth="1.5" />
      </>
    )}
  </svg>
);

function drawPixelFlag(ctx: CanvasRenderingContext2D, x: number, y: number, cs: number): void {
  const cx = x + cs * 0.5;
  const cy = y + cs * 0.5;
  const s = cs * 0.34;
  ctx.save();
  // Base
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx - s * 0.72, cy + s * 0.55, s * 1.44, Math.max(2, s * 0.3));
  ctx.fillRect(cx - s * 0.4, cy + s * 0.32, s * 0.8, Math.max(2, s * 0.25));
  // Pole
  ctx.fillRect(cx - s * 0.08, cy - s * 0.75, Math.max(2, s * 0.22), s * 1.15);
  // Red pennant
  ctx.fillStyle = '#ff0000';
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.14, cy - s * 0.82);
  ctx.lineTo(cx - s * 0.8, cy - s * 0.34);
  ctx.lineTo(cx + s * 0.14, cy + s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPixelMine(ctx: CanvasRenderingContext2D, x: number, y: number, cs: number, wrongX = false): void {
  const cx = x + cs * 0.5;
  const cy = y + cs * 0.5;
  const r = cs * 0.27;
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1.5, cs * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.45, cy);
  ctx.lineTo(cx + r * 1.45, cy);
  ctx.moveTo(cx, cy - r * 1.45);
  ctx.lineTo(cx, cy + r * 1.45);
  ctx.moveTo(cx - r * 1.05, cy - r * 1.05);
  ctx.lineTo(cx + r * 1.05, cy + r * 1.05);
  ctx.moveTo(cx + r * 1.05, cy - r * 1.05);
  ctx.lineTo(cx - r * 1.05, cy + r * 1.05);
  ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - r * 0.32, cy - r * 0.32, Math.max(1.4, r * 0.26), 0, Math.PI * 2);
  ctx.fill();

  if (wrongX) {
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = Math.max(2, cs * 0.11);
    ctx.beginPath();
    ctx.moveTo(x + cs * 0.18, y + cs * 0.18);
    ctx.lineTo(x + cs * 0.82, y + cs * 0.82);
    ctx.moveTo(x + cs * 0.82, y + cs * 0.18);
    ctx.lineTo(x + cs * 0.18, y + cs * 0.82);
    ctx.stroke();
  }
  ctx.restore();
}

export const MinesweeperView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [pressing, setPressing] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const gridMetaRef = useRef<{ x0: number; y0: number; cs: number }>({ x0: 0, y0: 0, cs: 24 });

  const rows = Number(state.rows ?? 9);
  const cols = Number(state.cols ?? 9);
  const diff = String(state.diff ?? 'easy');
  const qmark = Boolean(state.qmark ?? true);
  const minesLeft = Number(state.mines_left ?? 10);
  const elapsed = Number(state.elapsed ?? 0);
  const over = Boolean(state.over ?? false);
  const won = Boolean(state.won ?? false);
  const cellState = useMemo(() => (state.cell_state as number[]) ?? [], [state.cell_state]);
  const visibleAdj = useMemo(() => (state.visible_adj as number[]) ?? [], [state.visible_adj]);
  const mineFlags = useMemo(() => (state.mine_flags as number[]) ?? [], [state.mine_flags]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h) => {
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(0, 0, w, h);

      const cs = Math.max(16, Math.min(Math.floor((w - 12) / cols), Math.floor((h - 12) / rows), 36));
      const bw = cs * cols;
      const bh = cs * rows;
      const x0 = Math.floor((w - bw) / 2);
      const y0 = Math.floor((h - bh) / 2);
      gridMetaRef.current = { x0, y0, cs };

      // Outer classic sunken 3px bezel around the minefield
      ctx.fillStyle = '#808080';
      ctx.fillRect(x0 - 3, y0 - 3, bw + 6, 3);
      ctx.fillRect(x0 - 3, y0 - 3, 3, bh + 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 - 3, y0 + bh, bw + 6, 3);
      ctx.fillRect(x0 + bw, y0 - 3, 3, bh + 6);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const x = x0 + c * cs;
          const y = y0 + r * cs;
          const st = Number(cellState[i] ?? 0);
          const mFlag = Number(mineFlags[i] ?? 0);

          if (over && (mFlag === 1 || mFlag === 2 || mFlag === 3)) {
            // Flat revealed cell on explosion / game end
            ctx.fillStyle = mFlag === 2 ? '#ff0000' : '#c0c0c0';
            ctx.fillRect(x, y, cs, cs);
            ctx.strokeStyle = '#808080';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
            drawPixelMine(ctx, x, y, cs, mFlag === 3);
            continue;
          }

          if (st === 3) {
            ctx.fillStyle = '#c0c0c0';
            ctx.fillRect(x, y, cs, cs);
            ctx.strokeStyle = '#808080';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 0.5, y + cs);
            ctx.lineTo(x + 0.5, y + 0.5);
            ctx.lineTo(x + cs, y + 0.5);
            ctx.stroke();

            const num = Number(visibleAdj[i] ?? 0);
            if (num > 0) {
              ctx.fillStyle = NUM_COLORS[num] ?? '#000000';
              ctx.font = `900 ${Math.floor(cs * 0.64)}px "Tahoma", "Arial Black", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(num), x + cs / 2, y + cs / 2 + 1);
            }
          } else {
            // Classic 3D raised Windows button tile
            ctx.fillStyle = '#c0c0c0';
            ctx.fillRect(x, y, cs, cs);
            const bv = cs >= 26 ? 2.5 : 2;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x, y, cs, bv);
            ctx.fillRect(x, y, bv, cs);
            ctx.fillStyle = '#808080';
            ctx.fillRect(x, y + cs - bv, cs, bv);
            ctx.fillRect(x + cs - bv, y, bv, cs);

            if (st === 1) {
              drawPixelFlag(ctx, x, y, cs);
            } else if (st === 2) {
              ctx.fillStyle = '#000000';
              ctx.font = `900 ${Math.floor(cs * 0.62)}px "Tahoma", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('?', x + cs / 2, y + cs / 2 + 1);
            }
          }
        }
      }
      return false;
    },
    [rows, cols, over, cellState, visibleAdj, mineFlags],
  );

  const cellAtPointer = (e: React.MouseEvent<HTMLCanvasElement>): { r: number; c: number } | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { x0, y0, cs } = gridMetaRef.current;
    const c = Math.floor((px - x0) / cs);
    const r = Math.floor((py - y0) / cs);
    if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
    return { r, c };
  };

  const handleRestart = (nextDiff?: string, nextQmark?: boolean) => {
    setMenuOpen(false);
    if (nextDiff && nextDiff !== diff) {
      Net.setRule('diff', nextDiff);
    }
    if (typeof nextQmark === 'boolean' && nextQmark !== qmark) {
      Net.setRule('qmark', nextQmark ? 'on' : 'off');
    }
    if (over) {
      Net.startGame();
    } else {
      Net.sendAction({
        type: 'restart',
        ...(nextDiff ? { diff: nextDiff } : {}),
        ...(typeof nextQmark === 'boolean' ? { qmark: nextQmark } : {}),
      });
    }
  };

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setMenuOpen(false);
    if (over) return;
    if (e.button === 0 || e.button === 1) {
      setPressing(true);
    }
  };

  const onMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setPressing(false);
    if (over) return;
    const cell = cellAtPointer(e);
    if (!cell) return;
    const idx = cell.r * cols + cell.c;
    const st = Number(cellState[idx] ?? 0);

    if (e.button === 1) {
      e.preventDefault();
      if (st === 3) Net.sendAction({ type: 'chord', r: cell.r, c: cell.c });
      return;
    }

    if (e.button === 2) return;

    // Left click
    if (st === 3) {
      // Clicking revealed number attempts chording if flags match
      const num = Number(visibleAdj[idx] ?? 0);
      if (num > 0) {
        Net.sendAction({ type: 'chord', r: cell.r, c: cell.c });
      }
      return;
    }
    if (flagMode) {
      Net.sendAction({ type: 'flag', r: cell.r, c: cell.c });
    } else {
      Net.sendAction({ type: 'reveal', r: cell.r, c: cell.c });
    }
  };

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setPressing(false);
    if (over) return;
    const cell = cellAtPointer(e);
    if (!cell) return;
    const idx = cell.r * cols + cell.c;
    const st = Number(cellState[idx] ?? 0);
    if (st === 3) {
      const num = Number(visibleAdj[idx] ?? 0);
      if (num > 0) Net.sendAction({ type: 'chord', r: cell.r, c: cell.c });
    } else {
      Net.sendAction({ type: 'flag', r: cell.r, c: cell.c });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setFlagMode((v) => !v);
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'F2') {
        e.preventDefault();
        handleRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const mood: 'normal' | 'press' | 'won' | 'dead' = over
    ? won
      ? 'won'
      : 'dead'
    : pressing
      ? 'press'
      : 'normal';

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-2 md:p-4 select-none overflow-hidden"
      style={{
        background: 'radial-gradient(ellipse at center, #5c3419 0%, #3a1f0e 65%, #1d0e06 100%)',
      }}
      onClick={() => menuOpen && setMenuOpen(false)}
    >
      {/* Classic Windows 98/XP Minesweeper Window Frame */}
      <div
        className="flex flex-col w-full max-w-[960px] h-full max-h-[680px] text-black shadow-2xl"
        style={{
          backgroundColor: '#c0c0c0',
          borderTop: '3px solid #ffffff',
          borderLeft: '3px solid #ffffff',
          borderRight: '3px solid #808080',
          borderBottom: '3px solid #808080',
        }}
      >
        {/* Classic Windows Title Bar */}
        <div
          className="flex items-center justify-between px-2 py-1 text-white text-sm font-bold shrink-0"
          style={{ background: 'linear-gradient(90deg, #000080, #1084d0)' }}
        >
          <div className="flex items-center gap-1.5">
            <CartoonAvatar
              seed={avatarSeedForSeat(Math.max(0, mySeat), names[Math.max(0, mySeat)])}
              size={20}
              isSelf
            />
            <span className="inline-block w-3.5 h-3.5 bg-[#c0c0c0] text-black text-[10px] leading-[14px] text-center font-black border border-white">
              💣
            </span>
            <span>扫雷 (Minesweeper)</span>
          </div>
          <span className="text-[11px] font-normal text-white/85 hidden sm:inline">
            左键翻开 · 右键插旗 · 点击数字快速扫雷 · F2/R 重开
          </span>
        </div>

        {/* Classic Menu Bar */}
        <div
          className="relative flex items-center gap-2 px-2 py-0.5 text-xs border-b border-[#808080] shrink-0"
          style={{ backgroundColor: '#ece9d8' }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="px-2 py-0.5 hover:bg-[#316ac5] hover:text-white cursor-pointer"
          >
            游戏(<u>G</u>)
          </button>

          <button
            type="button"
            onClick={() => handleRestart('easy')}
            className={`px-2 py-0.5 cursor-pointer ${diff === 'easy' ? 'bg-[#316ac5] text-white font-bold' : 'hover:bg-[#d8d4c5]'}`}
          >
            初级(9×9)
          </button>
          <button
            type="button"
            onClick={() => handleRestart('medium')}
            className={`px-2 py-0.5 cursor-pointer ${diff === 'medium' ? 'bg-[#316ac5] text-white font-bold' : 'hover:bg-[#d8d4c5]'}`}
          >
            中级(16×16)
          </button>
          <button
            type="button"
            onClick={() => handleRestart('hard')}
            className={`px-2 py-0.5 cursor-pointer ${diff === 'hard' ? 'bg-[#316ac5] text-white font-bold' : 'hover:bg-[#d8d4c5]'}`}
          >
            高级(30×16)
          </button>

          <div className="flex-1" />

          <button
            type="button"
            onClick={() => setFlagMode((v) => !v)}
            className={`px-2 py-0.5 border cursor-pointer ${
              flagMode
                ? 'bg-[#c62828] text-white border-[#800000] font-bold'
                : 'bg-[#d4d0c8] text-black border-[#808080] hover:bg-[#e5e2db]'
            }`}
          >
            🚩 插旗模式[F] {flagMode ? '开' : '关'}
          </button>

          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-2 top-full z-20 w-44 py-1 text-xs text-black shadow-lg"
              style={{
                backgroundColor: '#ece9d8',
                borderTop: '2px solid #ffffff',
                borderLeft: '2px solid #ffffff',
                borderRight: '2px solid #808080',
                borderBottom: '2px solid #808080',
              }}
            >
              <button
                type="button"
                onClick={() => handleRestart()}
                className="w-full text-left px-3 py-1 hover:bg-[#316ac5] hover:text-white flex justify-between"
              >
                <span>开局(N)</span>
                <span className="opacity-70">F2</span>
              </button>
              <div className="my-1 border-t border-[#aca899]" />
              <button
                type="button"
                onClick={() => handleRestart('easy')}
                className="w-full text-left px-3 py-1 hover:bg-[#316ac5] hover:text-white"
              >
                {diff === 'easy' ? '✓ ' : '　 '}初级 (9×9, 10雷)
              </button>
              <button
                type="button"
                onClick={() => handleRestart('medium')}
                className="w-full text-left px-3 py-1 hover:bg-[#316ac5] hover:text-white"
              >
                {diff === 'medium' ? '✓ ' : '　 '}中级 (16×16, 40雷)
              </button>
              <button
                type="button"
                onClick={() => handleRestart('hard')}
                className="w-full text-left px-3 py-1 hover:bg-[#316ac5] hover:text-white"
              >
                {diff === 'hard' ? '✓ ' : '　 '}高级 (30×16, 99雷)
              </button>
              <div className="my-1 border-t border-[#aca899]" />
              <button
                type="button"
                onClick={() => handleRestart(undefined, !qmark)}
                className="w-full text-left px-3 py-1 hover:bg-[#316ac5] hover:text-white"
              >
                {qmark ? '✓ ' : '　 '}标记(?) (M)
              </button>
            </div>
          )}
        </div>

        {/* Classic Beveled Minefield Container */}
        <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2.5">
          {/* Top LED Counter + Smiley + Timer Bar */}
          <div
            className="flex items-center justify-between px-3 py-2 shrink-0"
            style={{
              backgroundColor: '#c0c0c0',
              borderTop: '3px solid #808080',
              borderLeft: '3px solid #808080',
              borderRight: '3px solid #ffffff',
              borderBottom: '3px solid #ffffff',
            }}
          >
            <SevenSegDisplay value={minesLeft} />

            <button
              type="button"
              title="点击重新开始"
              onClick={() => handleRestart()}
              className="w-9 h-9 flex items-center justify-center cursor-pointer active:translate-y-[1px]"
              style={{
                backgroundColor: '#c0c0c0',
                borderTop: '3px solid #ffffff',
                borderLeft: '3px solid #ffffff',
                borderRight: '3px solid #808080',
                borderBottom: '3px solid #808080',
              }}
            >
              <SmileyIcon mood={mood} />
            </button>

            <SevenSegDisplay value={elapsed} />
          </div>

          {/* Mine Grid Canvas */}
          <div className="flex-1 min-h-0 relative">
            <canvas
              ref={canvasRef}
              onMouseDown={onMouseDown}
              onMouseUp={onMouseUp}
              onMouseLeave={() => setPressing(false)}
              onContextMenu={onContextMenu}
              className="w-full h-full block cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
