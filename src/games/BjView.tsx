import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { BJ_RANK_TXT, bjRank, bjSuit } from '../shared/games/blackjack/BjLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawCardBack, drawPokerCard, type SuitIndex } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function bjStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const mh = Number(s.match_hand ?? 1);
  const mhs = Number(s.match_hands ?? 1);
  const prog = mhs > 1 ? `第${mh}/${mhs}手 ｜ ` : '';
  if (s.over) return `${prog}整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${prog}请点「继续下一手」 ｜ ${ev}`;
  const ph = String(s.phase ?? '');
  const cur = Number(s.current_seat ?? -1);
  if (ph === 'bet') {
    const me = (s.me as Record<string, unknown>) ?? {};
    return `${prog}${me.bet_opts ? '请选择下注金额' : '等其他人下注…'} ｜ ${ev}`;
  }
  const tip = cur === seat ? '轮到你：要牌还是停牌？' : `等待 ${nm(names, cur)}…`;
  return `${prog}${tip} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 5; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i)).replaceAll(`玩家${i + 1}`, nm(names, i));
  }
  return out;
}

export const BjView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const animRef = useRef<{ seen: Record<string, number>; cardMs: Record<string, number>; until: number }>({
    seen: {},
    cardMs: {},
    until: 0,
  });

  useEffect(() => {
    const co = state.callout as { seq?: number; kind?: string; text?: string } | null | undefined;
    if (co && typeof co.seq === 'number' && co.seq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = co.seq;
      setCallout({ kind: String(co.kind ?? 'info'), text: fixNames(String(co.text ?? ''), names) });
      const tid = window.setTimeout(() => setCallout(null), 3200);
      return () => window.clearTimeout(tid);
    }
    if (!co) setCallout(null);
    return undefined;
  }, [state.callout, names]);

  useEffect(() => {
    const now = performance.now();
    let order = 0;
    const d = (state.dealer as number[]) ?? [];
    for (let i = 0; i < d.length; i++) {
      const key = `d:${i}`;
      if (animRef.current.seen[key] !== Number(d[i])) {
        animRef.current.seen[key] = Number(d[i]);
        animRef.current.cardMs[key] = now + order * 110;
        order += 1;
      }
    }
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];
    for (const p of ps) {
      const hs = (p.hands as Array<Record<string, unknown>>) ?? [];
      for (let hk = 0; hk < hs.length; hk++) {
        const cards = (hs[hk].cards as number[]) ?? [];
        for (let i = 0; i < cards.length; i++) {
          const key2 = `${Number(p.seat)}:${hk}:${i}`;
          if (animRef.current.seen[key2] !== Number(cards[i])) {
            animRef.current.seen[key2] = Number(cards[i]);
            animRef.current.cardMs[key2] = now + order * 110;
            order += 1;
          }
        }
      }
    }
    if (order > 0) {
      animRef.current.until = Math.max(animRef.current.until, now + 260 + order * 110);
    }
  }, [state]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number) => {
    if (c < 0) {
      drawCardBack(ctx, x, y, w, h, 'blue');
      return;
    }
    const rk = bjRank(c);
    const su = bjSuit(c) as SuitIndex;
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: BJ_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3,
    });
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      ctx.save();
      ctx.fillStyle = '#155e3a';
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(w / 2, -h * 0.6, h * 1.25, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.strokeStyle = '#d4a640';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      drawText(ctx, '黑杰克 1赔1.5 ｜ 庄家补到17点', w / 2, h * 0.42, {
        size: 17,
        color: 'rgba(255,255,255,0.45)',
        align: 'center',
      });

      const cw = Math.max(46, Math.min(w / 13.5, h * 0.15, 84));
      const ch = cw * 1.4;
      const d = (state.dealer as number[]) ?? [];
      const dStep = cw * 0.78;
      const dx = w / 2 - (Math.max(d.length - 1, 0) * dStep + cw) / 2;
      drawText(ctx, '庄家', w / 2, 26, { size: 22, color: '#ffffff', align: 'center', bold: true });

      const drawFlipped = (key: string, x: number, y: number, rw: number, rh: number, c: number) => {
        const fe = easeOutCubic((now - (animRef.current.cardMs[key] ?? -100000)) / 220);
        const sx = Math.max(fe, 0.04);
        ctx.save();
        if (sx < 1) {
          const cx = x + rw / 2;
          ctx.translate(cx * (1 - sx), 0);
          ctx.scale(sx, 1);
        }
        drawCard(ctx, x, y, rw, rh, c);
        ctx.restore();
      };

      for (let i = 0; i < d.length; i++) {
        drawFlipped(`d:${i}`, dx + i * dStep, 40, cw, ch, Number(d[i]));
      }
      if (d.length > 0) {
        const dt = Number(state.dealer_total ?? 0);
        let txt = state.over || state.sub_over ? `${dt} 点` : `明牌 ${dt} 点`;
        if (dt > 21) txt = `${dt} 点 爆了`;
        drawText(ctx, txt, w / 2, 40 + ch + 26, { size: 20, color: '#ffe066', align: 'center', bold: true });
      }

      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = Math.max(ps.length, 1);
      const seatGap = n >= 4 ? Math.max(14, Math.round(w * 0.018)) : 18;
      const bw = Math.min((w - seatGap * (n + 1)) / n, 320);
      const x0 = (w - (bw + seatGap) * n + seatGap) / 2;
      const baseY0 = Math.max(h * 0.49, 40 + ch + 44);
      const cur = Number(state.current_seat ?? -1);

      for (let k = 0; k < ps.length; k++) {
        const p = ps[k];
        const s = Number(p.seat);
        const bx = x0 + k * (bw + seatGap);
        const norm = n > 1 ? (2 * k) / (n - 1) - 1 : 0;
        const arcShift = n >= 3 ? Math.round((1 - norm * norm) * Math.min(26, h * 0.04)) : 0;
        const y0 = baseY0 + arcShift;
        const bh = Math.max(100, h - y0 - 74);
        ctx.save();
        ctx.fillStyle = s === cur ? 'rgba(217, 166, 26, 0.45)' : 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(bx, y0, bw, bh);
        if (s === cur) {
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, y0, bw, bh);
        }
        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), bx + 8, y0 + 22, {
          size: 16,
          color: '#ffffff',
          bold: true,
          maxWidth: bw - 16,
        });
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}`, bx + 8, y0 + 44, {
          size: 15,
          color: '#ffe066',
          maxWidth: bw - 16,
        });
        const hs = (p.hands as Array<Record<string, unknown>>) ?? [];
        if (!hs.length) {
          const t2 = p.has_bet ? `已下注 ${Number(p.bet ?? 0)}` : '下注中…';
          drawText(ctx, t2, bx + 8, y0 + 72, { size: 16, color: '#ffffff', maxWidth: bw - 16 });
          ctx.restore();
          continue;
        }
        const cols = hs.length >= 2 ? 2 : 1;
        const rows = Math.ceil(hs.length / cols);
        const colPad = 6;
        const colW = (bw - 12 - (cols - 1) * colPad) / cols;
        const availH = Math.max(76, bh - 56);
        const rowH = availH / rows;
        const scw =
          hs.length === 1
            ? Math.max(36, Math.min(cw * 0.92, (availH - 26) / 1.4))
            : Math.max(24, Math.min(cw * 0.72, (colW - 10) / 1.85, (rowH - 24) / 1.4));
        const sch = scw * 1.4;
        for (let hk = 0; hk < hs.length; hk++) {
          const col = hk % cols;
          const row = Math.floor(hk / cols);
          const hx0 = bx + 6 + col * (colW + colPad);
          const hy0 = y0 + 52 + row * rowH;
          const hObj = hs[hk];
          const cards = (hObj.cards as number[]) ?? [];
          const pStep = cards.length > 1 ? Math.min(scw * 0.72, (colW - 8 - scw) / (cards.length - 1)) : 0;
          for (let i = 0; i < cards.length; i++) {
            drawFlipped(`${s}:${hk}:${i}`, hx0 + 4 + i * pStep, hy0 + 2, scw, sch, Number(cards[i]));
          }
          const soft = hObj.soft && Number(hObj.total ?? 0) < 21 ? '软' : '';
          let tt = `${soft}${Number(hObj.total ?? 0)}点 · ${Number(hObj.bet ?? 0)}`;
          if (hObj.doubled) tt += '×2';
          const res = String(hObj.result ?? '');
          if (res) tt += ' ' + res;
          let colTxt = '#ffffff';
          if (res === '赢' || res === '黑杰克') colTxt = '#7cfc9a';
          else if (res === '输' || res === '爆牌') colTxt = '#ff8a80';
          else if (res === '投降') colTxt = '#ffd54f';
          if (hObj.active) {
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 2;
            ctx.strokeRect(hx0, hy0 - 1, colW, Math.min(rowH - 2, sch + 23));
          }
          drawText(ctx, tt, hx0 + 4, hy0 + sch + 17, {
            size: hs.length >= 2 ? 12.5 : 15,
            color: colTxt,
            maxWidth: colW - 8,
            bold: true,
          });
        }
        ctx.restore();
      }
      return now < animRef.current.until;
    },
    [state, mySeat, names],
  );

  const actions = useMemo(() => {
    const out: Array<{ label: string; highlight?: boolean; disabled?: boolean; title?: string; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const mh = Number(state.match_hand ?? 1);
        const mhs = Number(state.match_hands ?? 5);
        out.push({
          label: `继续下一手（第${mh + 1}/${mhs}手）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }
    const me = state.me as Record<string, unknown> | undefined;
    if (!me || !Object.keys(me).length || state.over) return out;
    if (Array.isArray(me.bet_opts)) {
      for (const b of me.bet_opts as number[]) {
        const amt = Number(b);
        out.push({ label: `下注 ${amt}`, onClick: () => Net.sendAction({ type: 'bet', amount: amt }) });
      }
    } else {
      if (me.can_hit ?? true) out.push({ label: '要牌', onClick: () => Net.sendAction({ type: 'hit' }) });
      out.push({ label: '停牌', onClick: () => Net.sendAction({ type: 'stand' }) });
      if (me.can_double) out.push({ label: '加倍', onClick: () => Net.sendAction({ type: 'double' }) });
      out.push({
        label: '分牌',
        highlight: Boolean(me.can_split),
        disabled: !me.can_split,
        title: me.can_split
          ? '将两张相同点数牌拆成两手'
          : me.split_by_rank
            ? '仅限头两张牌面相同（如8+8/Q+Q）且筹码足够时分牌'
            : '头两张点数相同（含10/J/Q/K）且筹码足够时可分牌',
        onClick: () => Net.sendAction({ type: 'split' }),
      });
      if (me.can_surrender) {
        out.push({ label: '投降', onClick: () => Net.sendAction({ type: 'surrender' }) });
      }
    }
    return out;
  }, [state, mySeat]);

  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {callout && (
        <div className="pointer-events-none absolute top-3 right-3 z-20 max-w-[320px]">
          <div
            className={`px-3.5 py-1.5 rounded-xl font-bold text-sm shadow-lg border backdrop-blur-sm ${
              callout.kind === 'danger'
                ? 'bg-red-900/90 text-red-100 border-red-400'
                : callout.kind === 'bomb'
                  ? 'bg-amber-900/90 text-[#ffe066] border-[#ffe066]'
                  : 'bg-black/80 text-[#ffe066] border-[#d9a521]/60'
            }`}
          >
            {callout.text}
          </div>
        </div>
      )}
      {ruleHint && !state.over && !state.sub_over && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[68px] flex justify-center px-3 z-10">
          <div className="px-3 py-1 rounded-lg bg-black/75 border border-white/15 text-[#ffe066] text-xs font-medium shadow">
            💡 {ruleHint}
          </div>
        </div>
      )}
      {actions.length > 0 && (
        <div className="absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-3 pointer-events-none">
          {actions.map((a, idx) => (
            <button
              key={idx}
              type="button"
              disabled={a.disabled}
              title={a.title}
              onClick={a.onClick}
              className={`pointer-events-auto min-w-[104px] h-12 px-5 rounded-xl font-bold text-lg shadow-lg border whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                a.highlight
                  ? 'bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] border-[#ffe066]'
                  : 'bg-[#2b7a4f] hover:bg-[#35935f] text-white border-white/15'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
