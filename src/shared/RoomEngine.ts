import {
  defaultMatchCount,
  defaultRoundPoints,
  defaultRules,
  getGame,
  getMatchCountConfig,
  isInternalMatchCountGame,
} from './GameRegistry.ts';
import { createGameLogic } from './games/factory.ts';
import type { GameLogic, PublicRoomSummary, RoomData, RoundScoreEntry, SeatInfo } from './types.ts';

export const CHAT_PHRASES = [
  '大家好，很高兴见到各位！',
  '快点吧，我等得花儿都谢了！',
  '你的牌打得也太好了！',
  '不要走，决战到天亮！',
  '和你合作真是太愉快了！',
  '不好意思，我要离开一会儿',
  '又断线了，网络怎么这么差',
  '厉害厉害，佩服佩服！',
  '风水轮流转，下一局到我了',
  '再来一局！',
  '承让承让～',
  '谢谢老板！',
] as const;

const BOT_WIN_PHRASES = ['承让承让～', '谢谢老板！', '这把手气不错', '厉害吧，再来一局！'];
const BOT_LOSE_PHRASES = [
  '风水轮流转，下一局到我了',
  '你的牌打得也太好了！',
  '再来一局！',
  '厉害厉害，佩服佩服！',
];

export type RoomEventMsg =
  | { t: 'welcome'; peer: number; seat: number }
  | { t: 'room'; room: RoomData }
  | { t: 'state'; state: Record<string, unknown> }
  | { t: 'toast'; text: string }
  | { t: 'reject'; reason: string }
  | { t: 'chat'; seat: number; name: string; text: string };

export interface RoomTransport {
  sendToPeer(peer: number, msg: RoomEventMsg): void;
  broadcast(msg: RoomEventMsg): void;
  kickPeer?(peer: number, reason: string): void;
  onRoomUpdated?(room: RoomData): void;
}

function emptySeat(): SeatInfo {
  return { kind: 'empty', peer: 0, name: '', away: '' };
}

function botSeat(i: number): SeatInfo {
  return { kind: 'bot', peer: 0, name: `电脑${i + 1}`, away: '' };
}

export class RoomEngine {
  room: RoomData;
  hostPeer: number;
  private transport: RoomTransport;
  private logic: GameLogic | null = null;
  private round = 0;
  private tallied = false;
  private timeouts: Record<number, number> = {};
  private chatMs: Record<number, number> = {};
  private botToken = 0;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private botChatTimer: ReturnType<typeof setTimeout> | null = null;
  private realtimeTimer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private seriesTotal = 1;
  private seriesRound = 0;
  private seriesCompleted = 0;
  private seriesOver = false;
  private seriesScores: Record<string, number> = {};
  private seriesWins: Record<string, number> = {};
  private seriesWinners: number[] = [];

  constructor(
    id: string,
    gameId: string,
    hostName: string,
    hostPeer: number,
    rules: Record<string, string>,
    offline: boolean,
    transport: RoomTransport,
  ) {
    this.hostPeer = hostPeer;
    this.transport = transport;
    const g = getGame(gameId);
    if (!g || !g.ready) {
      throw new Error('游戏未上线');
    }
    const cleanName = hostName.trim().slice(0, 12) || '玩家';
    const mergedRules = { ...defaultRules(gameId), ...rules };
    const countCfg = getMatchCountConfig(gameId);
    const rawPts = Math.trunc(Number(mergedRules.round_points ?? defaultRoundPoints(gameId)));
    mergedRules.round_points = String(
      Number.isFinite(rawPts) && rawPts >= 1 ? Math.min(9999, rawPts) : Number(defaultRoundPoints(gameId)),
    );
    const rawCnt = Math.trunc(Number(mergedRules[countCfg.key] ?? countCfg.defaultVal));
    mergedRules[countCfg.key] = String(
      Number.isFinite(rawCnt) && rawCnt >= 1 ? Math.min(99, rawCnt) : Number(countCfg.defaultVal),
    );
    let seatCount = g.seats ?? 2;
    let offlineSeats = g.offline_seats ?? seatCount;
    if (gameId === 'jx27king') {
      const pc = String(mergedRules.player_count ?? '3') === '4' ? 4 : 3;
      seatCount = pc;
      offlineSeats = pc;
    }
    const seats: SeatInfo[] = [];
    for (let i = 0; i < seatCount; i++) {
      if (i === 0) {
        seats.push({ kind: 'human', peer: hostPeer, name: cleanName, away: '' });
      } else if (offline && i < offlineSeats) {
        seats.push(botSeat(i));
      } else {
        seats.push(emptySeat());
      }
    }
    this.room = {
      id,
      game_id: gameId,
      title: `${cleanName}的${g.name}`,
      host: cleanName,
      rules: mergedRules,
      seats,
      playing: false,
      scores: {},
      round_history: [],
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    this.logic = null;
  }

  private clearTimers(): void {
    this.botToken += 1;
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botChatTimer) {
      clearTimeout(this.botChatTimer);
      this.botChatTimer = null;
    }
    if (this.realtimeTimer) {
      clearInterval(this.realtimeTimer);
      this.realtimeTimer = null;
    }
  }

  summary(): PublicRoomSummary {
    const g = getGame(this.room.game_id);
    const filled = this.room.seats.filter((s) => s.kind !== 'empty').length;
    return {
      id: this.room.id,
      room: this.room.title,
      game_id: this.room.game_id,
      game_name: g?.name ?? this.room.game_id,
      host: this.room.host,
      players: filled,
      seats: this.room.seats.length,
      playing: this.room.playing,
    };
  }

  humanPeers(): number[] {
    return this.room.seats.filter((s) => s.kind === 'human' && s.peer > 0).map((s) => s.peer);
  }

  seatOfPeer(peer: number): number {
    return this.room.seats.findIndex((s) => s.kind === 'human' && s.peer === peer);
  }

  private turnTime(): number {
    const v = String(this.room.rules.timer ?? 'off');
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && String(n) === v ? n : 0;
  }

  private cloneRoom(): RoomData {
    return {
      ...this.room,
      rules: { ...this.room.rules },
      seats: this.room.seats.map((s) => ({ ...s })),
      scores: { ...this.room.scores },
      round_history: (this.room.round_history ?? []).map((e) => ({
        round: e.round,
        deltas: { ...e.deltas },
        totals: { ...e.totals },
        winners: [...e.winners],
      })),
      carry: this.room.carry ? { ...this.room.carry } : undefined,
    };
  }

  broadcastRoom(): void {
    const snap = this.cloneRoom();
    this.transport.broadcast({ t: 'room', room: snap });
    this.transport.onRoomUpdated?.(snap);
  }

  private toastAll(text: string): void {
    this.transport.broadcast({ t: 'toast', text });
  }

  private publicStateFor(seat: number): Record<string, unknown> {
    if (!this.logic) return {};
    const s = this.logic.getStateFor ? this.logic.getStateFor(seat) : this.logic.getState();
    const externalSeries = !isInternalMatchCountGame(this.room.game_id);
    const isOver = this.logic.isOver();
    return {
      ...s,
      game_id: this.room.game_id,
      round: this.round,
      turn_time: this.turnTime(),
      ...(externalSeries
        ? {
            series_mode: true,
            series_round: this.seriesRound,
            series_total: this.seriesTotal,
            series_completed: this.seriesCompleted,
            series_sub_over: isOver && !this.seriesOver,
            series_over: this.seriesOver,
            series_scores: { ...this.seriesScores },
            series_wins: { ...this.seriesWins },
            series_winners: [...this.seriesWinners],
          }
        : {
            series_mode: false,
            series_sub_over: false,
            series_over: isOver,
          }),
    };
  }

  private seriesTarget(): number {
    const fallback = Number(defaultMatchCount(this.room.game_id)) || 5;
    const raw = Math.trunc(Number(this.room.rules.match_len ?? fallback));
    if (!Number.isFinite(raw) || raw < 1) return fallback;
    return Math.min(99, raw);
  }

  private roundPoints(): number {
    const fallback = Number(defaultRoundPoints(this.room.game_id)) || 10;
    const raw = Math.trunc(Number(this.room.rules.round_points ?? fallback));
    if (!Number.isFinite(raw) || raw < 1) return fallback;
    return Math.min(9999, raw);
  }

  private maybeTally(): void {
    if (!this.logic || this.tallied || !this.logic.isOver()) return;
    this.tallied = true;
    this.botChatAfterGame();
    if (this.logic.carryOut) {
      this.room.carry = this.logic.carryOut();
    }
    const st = this.logic.getState();
    const winners = Array.isArray(st.winners) ? (st.winners as number[]).map(Number) : [];
    const mult = this.roundPoints();
    const tot = { ...this.room.scores };
    const deltas: Record<string, number> = {};

    if (this.logic.roundScores) {
      const sc = this.logic.roundScores();
      for (let i = 0; i < this.room.seats.length; i++) {
        if (this.room.seats[i].kind === 'empty' && i >= sc.length) continue;
        const k = String(i);
        const delta = Math.round(Number(sc[i] ?? 0) * mult);
        deltas[k] = delta;
        tot[k] = Number(tot[k] ?? 0) + delta;
      }
    } else {
      const activeSeats: number[] = [];
      for (let i = 0; i < this.room.seats.length; i++) {
        if (this.room.seats[i].kind !== 'empty') activeSeats.push(i);
      }
      for (const s of activeSeats) {
        const k = String(s);
        let delta = 0;
        if (activeSeats.length <= 1) {
          delta = winners.includes(s) ? mult : 0;
        } else if (winners.length > 0 && winners.length < activeSeats.length) {
          delta = winners.includes(s) ? mult : -mult;
        }
        deltas[k] = delta;
        tot[k] = Number(tot[k] ?? 0) + delta;
      }
    }

    this.room.scores = tot;
    if (!isInternalMatchCountGame(this.room.game_id)) {
      const nextSeriesScores = { ...this.seriesScores };
      const nextSeriesWins = { ...this.seriesWins };
      for (const [k, delta] of Object.entries(deltas)) {
        nextSeriesScores[k] = Number(nextSeriesScores[k] ?? 0) + delta;
        const seatIdx = Number(k);
        if (winners.includes(seatIdx)) {
          nextSeriesWins[k] = Number(nextSeriesWins[k] ?? 0) + 1;
        } else if (nextSeriesWins[k] === undefined) {
          nextSeriesWins[k] = 0;
        }
      }
      this.seriesScores = nextSeriesScores;
      this.seriesWins = nextSeriesWins;
      this.seriesCompleted += 1;
      this.seriesOver = this.seriesCompleted >= this.seriesTotal;
      if (this.seriesOver) {
        const activeSeats: number[] = [];
        for (let i = 0; i < this.room.seats.length; i++) {
          if (this.room.seats[i].kind !== 'empty') activeSeats.push(i);
        }
        if (activeSeats.length === 1) {
          const s0 = activeSeats[0];
          const w0 = Number(this.seriesWins[String(s0)] ?? 0);
          this.seriesWinners = w0 > this.seriesTotal / 2 ? [s0] : [];
        } else if (activeSeats.length >= 2) {
          let bestScore = -Infinity;
          let bestWins = -Infinity;
          let bestSeats: number[] = [];
          for (const s of activeSeats) {
            const sc = Number(this.seriesScores[String(s)] ?? 0);
            const wn = Number(this.seriesWins[String(s)] ?? 0);
            if (sc > bestScore || (sc === bestScore && wn > bestWins)) {
              bestScore = sc;
              bestWins = wn;
              bestSeats = [s];
            } else if (sc === bestScore && wn === bestWins) {
              bestSeats.push(s);
            }
          }
          this.seriesWinners = bestSeats;
        } else {
          this.seriesWinners = [];
        }
      }
    }
    const entry: RoundScoreEntry = {
      round: this.round,
      deltas,
      totals: { ...tot },
      winners,
    };
    this.room.round_history = [...(this.room.round_history ?? []), entry];
    this.broadcastRoom();
  }

  broadcastState(): void {
    if (!this.logic) return;
    this.maybeTally();
    if (this.logic.getStateFor) {
      for (const s of this.room.seats) {
        if (s.kind === 'human' && s.peer > 0) {
          this.transport.sendToPeer(s.peer, {
            t: 'state',
            state: this.publicStateFor(this.seatOfPeer(s.peer)),
          });
        }
      }
    } else {
      this.transport.broadcast({ t: 'state', state: this.publicStateFor(-1) });
    }
    this.scheduleBot();
  }

  handleHello(peer: number, rawName: string): boolean {
    const pname = rawName.trim().slice(0, 12) || '玩家';
    const seats = this.room.seats;
    let idx = -1;
    if (this.room.playing) {
      for (let i = 0; i < seats.length; i++) {
        if (seats[i].kind === 'bot' && seats[i].away === pname) {
          idx = i;
          break;
        }
      }
      if (idx === -1) {
        this.transport.sendToPeer(peer, {
          t: 'reject',
          reason: '游戏进行中，请等这一局结束再加入',
        });
        this.transport.kickPeer?.(peer, '游戏进行中，请等这一局结束再加入');
        return false;
      }
    } else {
      for (let i = 0; i < seats.length; i++) {
        if (seats[i].kind === 'empty') {
          idx = i;
          break;
        }
      }
      if (idx === -1) {
        this.transport.sendToPeer(peer, { t: 'reject', reason: '房间已满' });
        this.transport.kickPeer?.(peer, '房间已满');
        return false;
      }
    }
    let finalName = pname;
    if (!this.room.playing) {
      const used = new Set(seats.filter((s) => s.kind === 'human').map((s) => s.name));
      if (used.has(finalName)) {
        let suffix = 2;
        while (used.has(`${pname.slice(0, 9)}(${suffix})`)) suffix++;
        finalName = `${pname.slice(0, 9)}(${suffix})`;
      }
    }
    seats[idx] = { kind: 'human', peer, name: finalName, away: '' };
    if (idx === 0) {
      this.hostPeer = peer;
    }
    this.transport.sendToPeer(peer, { t: 'welcome', peer, seat: idx });
    this.broadcastRoom();
    if (this.room.playing) {
      this.toastAll(`${finalName} 回来了，继续游戏`);
      this.broadcastState();
    } else {
      this.toastAll(`${finalName} 加入了房间`);
    }
    return true;
  }

  handleMessage(peer: number, msg: Record<string, unknown>): void {
    const t = String(msg.t ?? '');
    if (t === 'hello') {
      this.handleHello(peer, String(msg.name ?? '玩家'));
    } else if (t === 'action') {
      this.handleAction(peer, (msg.a as Record<string, unknown>) ?? {});
    } else if (t === 'auto') {
      this.handleAuto(peer, Boolean(msg.on));
    } else if (t === 'chat') {
      this.handleChat(peer, String(msg.text ?? ''));
    } else if (t === 'seat' && peer === this.hostPeer) {
      this.handleSeat(Number(msg.seat ?? -1), String(msg.kind ?? 'empty'));
    } else if (t === 'rule' && peer === this.hostPeer) {
      const key = String(msg.key ?? '');
      const val = String(msg.value ?? '');
      const countCfg = getMatchCountConfig(this.room.game_id);
      const isCountKey = key === 'match_len' || key === 'match_hands' || key === countCfg.key;
      const canEdit =
        !this.room.playing ||
        ((key === 'round_points' || isCountKey) && (this.logic?.isOver() ?? false));
      if (canEdit && key) {
        if (key === 'round_points') {
          const parsed = Math.max(
            1,
            Math.min(9999, Math.trunc(Number(val)) || Number(defaultRoundPoints(this.room.game_id))),
          );
          this.room.rules[key] = String(parsed);
        } else if (key === 'match_len' || key === 'match_hands') {
          const parsed = Math.max(
            1,
            Math.min(99, Math.trunc(Number(val)) || Number(defaultMatchCount(this.room.game_id))),
          );
          this.room.rules[key] = String(parsed);
        } else {
          this.room.rules[key] = val;
        }
        if (this.room.game_id === 'jx27king' && key === 'player_count' && !this.room.playing) {
          const want = val === '4' ? 4 : 3;
          const hasBots = this.room.seats.some((s) => s.kind === 'bot');
          while (this.room.seats.length > want) {
            const removed = this.room.seats.pop();
            if (removed && removed.kind === 'human' && removed.peer > 0 && removed.peer !== this.hostPeer) {
              this.transport.sendToPeer(removed.peer, { t: 'reject', reason: '房主切换为3人局' });
              this.transport.kickPeer?.(removed.peer, '房主切换为3人局');
            }
          }
          while (this.room.seats.length < want) {
            const idx = this.room.seats.length;
            this.room.seats.push(hasBots ? botSeat(idx) : emptySeat());
          }
        }
        this.broadcastRoom();
      }
    } else if (t === 'start' && peer === this.hostPeer) {
      this.startGame();
    } else if (t === 'to_room' && peer === this.hostPeer) {
      this.toRoom();
    }
  }

  toRoom(): void {
    this.clearTimers();
    this.room.playing = false;
    this.logic = null;
    this.seriesTotal = 1;
    this.seriesRound = 0;
    this.seriesCompleted = 0;
    this.seriesOver = false;
    this.seriesScores = {};
    this.seriesWins = {};
    this.seriesWinners = [];
    this.broadcastRoom();
  }

  private handleSeat(i: number, kind: string): void {
    const seats = this.room.seats;
    if (i <= 0 || i >= seats.length || this.room.playing) return;
    const cur = seats[i];
    if (cur.kind === 'human' && cur.peer !== this.hostPeer && cur.peer > 0) {
      this.transport.sendToPeer(cur.peer, { t: 'reject', reason: '你被房主移出了房间' });
      this.transport.kickPeer?.(cur.peer, '你被房主移出了房间');
    }
    if (kind === 'bot') {
      seats[i] = botSeat(i);
    } else {
      seats[i] = emptySeat();
    }
    this.broadcastRoom();
  }

  startGame(): void {
    const g = getGame(this.room.game_id);
    if (!g) return;
    const seats = this.room.seats;
    let filled = seats.filter((s) => s.kind !== 'empty').length;
    let autoBots = 0;
    const minPlayers =
      this.room.game_id === 'jx27king'
        ? String(this.room.rules.player_count ?? '3') === '4'
          ? 4
          : 3
        : g.min_players ?? seats.length;
    for (let i = 0; i < seats.length && filled < minPlayers; i++) {
      if (seats[i].kind === 'empty') {
        seats[i] = botSeat(i);
        filled += 1;
        autoBots += 1;
      }
    }
    const allowed = this.room.game_id === 'jx27king' ? [minPlayers] : g.counts ?? [];
    if (allowed.length > 0) {
      while (!allowed.includes(filled) && filled < seats.length) {
        let added = false;
        for (let i = 0; i < seats.length; i++) {
          if (seats[i].kind === 'empty') {
            seats[i] = botSeat(i);
            filled += 1;
            autoBots += 1;
            added = true;
            break;
          }
        }
        if (!added) break;
      }
    }
    if (autoBots > 0) {
      this.toastAll(`人数不够，已自动补了 ${autoBots} 个电脑`);
    }
    const players: number[] = [];
    for (let i = 0; i < seats.length; i++) {
      if (seats[i].kind !== 'empty') players.push(i);
    }
    if (players.length < minPlayers) {
      this.transport.sendToPeer(this.hostPeer, {
        t: 'toast',
        text: `人数不足：至少需要 ${minPlayers} 人（可以把空位设为电脑）`,
      });
      return;
    }
    const newLogic = createGameLogic(this.room.game_id);
    if (!newLogic) return;
    this.clearTimers();
    this.logic = newLogic;
    for (const s of seats) {
      if (s.kind === 'human') s.auto = false;
    }
    this.timeouts = {};
    this.round += 1;
    this.tallied = false;
    if (!isInternalMatchCountGame(this.room.game_id)) {
      if (this.seriesOver) {
        this.seriesCompleted = 0;
        this.seriesOver = false;
        this.seriesScores = {};
        this.seriesWins = {};
        this.seriesWinners = [];
      }
      this.seriesTotal = this.seriesTarget();
      this.seriesRound = Math.min(this.seriesTotal, this.seriesCompleted + 1);
    } else {
      this.seriesTotal = 1;
      this.seriesRound = 1;
      this.seriesCompleted = 0;
      this.seriesOver = false;
      this.seriesScores = {};
      this.seriesWins = {};
      this.seriesWinners = [];
    }
    const initScores = { ...this.room.scores };
    for (const s of players) {
      const k = String(s);
      if (initScores[k] === undefined) initScores[k] = 0;
    }
    this.room.scores = initScores;
    if (!this.room.round_history) this.room.round_history = [];
    const setupRules: Record<string, unknown> = {
      ...this.room.rules,
      _carry: this.room.carry ?? {},
    };
    this.logic.setup(players, setupRules, this.round);
    this.room.playing = true;
    this.broadcastRoom();
    this.broadcastState();
    if (this.logic.tick) {
      this.startRealtimeLoop();
    }
  }

  private handleAction(sender: number, action: Record<string, unknown>): void {
    if (!this.logic || !this.room.playing) return;
    if (!action || typeof action !== 'object') return;
    const seat = this.seatOfPeer(sender);
    if (seat === -1) return;
    const res = this.logic.apply(seat, action);
    if (res !== '') {
      this.transport.sendToPeer(sender, { t: 'toast', text: res });
      return;
    }
    delete this.timeouts[seat];
    this.broadcastState();
  }

  private handleChat(sender: number, rawText: string): void {
    const now = Date.now();
    if (now - (this.chatMs[sender] ?? -10000) < 800) return;
    this.chatMs[sender] = now;
    const text = rawText.trim().replace(/\n/g, ' ').slice(0, 30);
    if (!text) return;
    const seat = this.seatOfPeer(sender);
    const name = seat >= 0 ? this.room.seats[seat].name : '观众';
    this.transport.broadcast({ t: 'chat', seat, name, text });
  }

  private botChatAfterGame(): void {
    if (!this.logic || Math.random() > 0.6) return;
    const st = this.logic.getState();
    const winners = Array.isArray(st.winners) ? (st.winners as number[]) : [];
    const bots: number[] = [];
    for (let i = 0; i < this.room.seats.length; i++) {
      if (this.room.seats[i].kind === 'bot' && !this.room.seats[i].away) {
        bots.push(i);
      }
    }
    if (bots.length === 0) return;
    const idx = bots[Math.floor(Math.random() * bots.length)];
    const pool = winners.includes(idx) ? BOT_WIN_PHRASES : BOT_LOSE_PHRASES;
    const text = pool[Math.floor(Math.random() * pool.length)];
    const r = this.round;
    this.botChatTimer = setTimeout(() => {
      if (this.destroyed || r !== this.round || idx >= this.room.seats.length) return;
      this.transport.broadcast({
        t: 'chat',
        seat: idx,
        name: this.room.seats[idx].name,
        text,
      });
    }, 1300);
  }

  private handleAuto(sender: number, on: boolean): void {
    const i = this.seatOfPeer(sender);
    if (i === -1) return;
    this.room.seats[i].auto = on;
    delete this.timeouts[i];
    this.broadcastRoom();
    if (this.room.playing && this.logic) {
      this.scheduleBot();
    }
  }

  private startRealtimeLoop(): void {
    const token = this.round;
    const logic = this.logic;
    if (!logic || !logic.tick) return;
    this.realtimeTimer = setInterval(() => {
      if (
        this.destroyed ||
        this.logic !== logic ||
        token !== this.round ||
        !this.room.playing ||
        logic.isOver()
      ) {
        if (this.realtimeTimer) {
          clearInterval(this.realtimeTimer);
          this.realtimeTimer = null;
        }
        return;
      }
      let changed = logic.tick!(0.25);
      for (let i = 0; i < this.room.seats.length; i++) {
        const sd = this.room.seats[i];
        if (sd.kind === 'bot' || sd.auto) {
          const a = logic.botAction(i);
          if (Object.keys(a).length > 0 && logic.apply(i, a) === '') {
            changed = true;
          }
        }
      }
      if (changed) {
        this.broadcastState();
      }
    }, 250);
  }

  private scheduleBot(): void {
    this.botToken += 1;
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || !this.logic || this.logic.isOver()) return;
    const seat = this.logic.currentSeat();
    if (seat < 0 || seat >= this.room.seats.length) return;
    const sd = this.room.seats[seat];
    const isBot = sd.kind === 'bot';
    const isAuto = Boolean(sd.auto);
    const token = this.botToken;
    if (isBot || isAuto) {
      const delayMs = Math.max(80, Math.round((isBot ? this.logic.botDelay() : 0.6) * 1000));
      this.botTimer = setTimeout(() => {
        if (this.destroyed || token !== this.botToken || !this.logic) return;
        this.runAuto(seat, false);
      }, delayMs);
      return;
    }
    const tl = this.turnTime();
    if (tl <= 0 || sd.kind !== 'human') return;
    if (this.logic.noTimer && this.logic.noTimer()) return;
    this.botTimer = setTimeout(() => {
      if (
        this.destroyed ||
        token !== this.botToken ||
        !this.logic ||
        this.logic.currentSeat() !== seat
      ) {
        return;
      }
      const cnt = (this.timeouts[seat] ?? 0) + 1;
      this.timeouts[seat] = cnt;
      if (cnt >= 2) {
        this.room.seats[seat].auto = true;
        this.toastAll(`${sd.name} 连续超时，已自动托管（点「取消托管」可恢复）`);
        this.broadcastRoom();
      } else {
        this.toastAll(`${sd.name} 超时，已自动处理`);
      }
      this.runAuto(seat, true);
    }, Math.round((tl + 0.3) * 1000));
  }

  private runAuto(seat: number, timedOut: boolean): void {
    if (!this.logic) return;
    let a: Record<string, unknown> = {};
    if (timedOut && this.logic.timeoutAction) {
      a = this.logic.timeoutAction(seat);
    }
    if (Object.keys(a).length === 0) {
      a = this.logic.botAction(seat);
    }
    if (Object.keys(a).length === 0) return;
    let res = this.logic.apply(seat, a);
    if (res !== '' && timedOut) {
      a = this.logic.botAction(seat);
      if (Object.keys(a).length === 0) return;
      res = this.logic.apply(seat, a);
    }
    if (res === '') {
      this.broadcastState();
    }
  }

  handleDisconnect(peer: number): void {
    const i = this.seatOfPeer(peer);
    if (i === -1) return;
    const nm = this.room.seats[i].name;
    if (this.room.playing) {
      this.room.seats[i] = {
        kind: 'bot',
        peer: 0,
        name: `${nm}(托管)`,
        away: nm,
      };
      this.toastAll(`${nm} 掉线了，电脑暂时托管；用同一昵称重新加入可继续`);
      this.broadcastRoom();
      this.broadcastState();
    } else {
      this.room.seats[i] = emptySeat();
      this.toastAll(`${nm} 离开了房间`);
      this.broadcastRoom();
    }
  }
}
