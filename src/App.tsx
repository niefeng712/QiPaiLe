import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Music } from './audio/Music';
import { Sfx } from './audio/Sfx';
import { FxLayer, type FxLayerHandle } from './components/FxLayer';
import { GameCard } from './components/GameCard';
import { WebGLAmbientStage, type WebGLSceneTheme } from './components/WebGLAmbientStage';
import { GameViewSwitch, getStatusText } from './games/GameViewSwitch';
import { CartoonAvatar, avatarSeedForSeat } from './games/avatarCanvas';
import { CHAT_PHRASES, Net } from './net/NetClient';

function webglThemeForGame(gameId: string): WebGLSceneTheme {
  switch (gameId) {
    case 'blackjack':
      return 'blackjack';
    case 'texas':
      return 'casino_green';
    case 'zhajinhua':
    case 'niuniu':
      return 'casino_crimson';
    case 'doudizhu':
    case 'doudizhu4':
    case 'paodekuai':
    case 'tuolaji':
    case 'jx27king':
    case 'lianliankan':
      return 'card_felt';
    case 'xuezhan':
    case 'tuidao':
    case 'dazhong':
    case 'jiangxi':
    case 'fuzhou':
    case 'ganzhou':
      return 'mahjong_cloth';
    case 'wintractor':
    case 'hearts':
    case 'solitaire':
    case 'spider':
    case 'freecell':
    case 'minesweeper':
      return 'classic_baize';
    default:
      return 'wood_desk';
  }
}
import {
  CATS,
  GAMES,
  defaultMatchCount,
  defaultRoundPoints,
  defaultRules,
  gameIcon,
  getGame,
  getMatchCountConfig,
  isMultiplierScoreGame,
  readyCount,
} from './shared/GameRegistry';

const SETTINGS_KEY = 'qipaile_settings';
const STATS_KEY = 'qipaile_stats';
const ROUND_PTS_KEY = 'qipaile_round_pts';
const MATCH_LEN_KEY = 'qipaile_match_len';
const RULE_DRAFTS_KEY = 'qipaile_rule_drafts';

interface StoredSettings {
  name: string;
  game: string;
  sfx: boolean;
  music: boolean;
}

type GameStatsMap = Record<string, [number, number, number]>;

function loadSettings(): StoredSettings {
  const randomName = `玩家${100 + Math.floor(Math.random() * 900)}`;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSettings>;
      const gInfo = parsed.game ? getGame(parsed.game) : undefined;
      return {
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 12) : randomName,
        game: gInfo && gInfo.ready ? gInfo.id : 'gomoku',
        sfx: typeof parsed.sfx === 'boolean' ? parsed.sfx : true,
        music: typeof parsed.music === 'boolean' ? parsed.music : true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { name: randomName, game: 'gomoku', sfx: true, music: true };
}

function saveSettings(s: StoredSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage errors
  }
}

function loadStats(): GameStatsMap {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: GameStatsMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v) && v.length >= 2) {
        out[k] = [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveStats(stats: GameStatsMap): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

function loadRoundPtsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ROUND_PTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Math.trunc(Number(v));
      if (Number.isFinite(n) && n >= 1 && n <= 9999) out[k] = String(n);
    }
    return out;
  } catch {
    return {};
  }
}

function saveRoundPtsMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(ROUND_PTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadMatchLenMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MATCH_LEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Math.trunc(Number(v));
      if (Number.isFinite(n) && n >= 1 && n <= 99) out[k] = String(n);
    }
    return out;
  } catch {
    return {};
  }
}

function saveMatchLenMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(MATCH_LEN_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadRuleDraftsMap(): Record<string, Record<string, string>> {
  try {
    const raw = localStorage.getItem(RULE_DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, Record<string, string>> = {};
    for (const [gid, obj] of Object.entries(parsed)) {
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const clean: Record<string, string> = {};
        for (const [rk, rv] of Object.entries(obj as Record<string, unknown>)) {
          if (typeof rv === 'string') clean[rk] = rv;
        }
        out[gid] = clean;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveRuleDraftsMap(map: Record<string, Record<string, string>>): void {
  try {
    localStorage.setItem(RULE_DRAFTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const SCORE_PRESETS = ['1', '5', '10', '20', '50', '100'];

interface NumberPresetControlProps {
  value: string;
  fallback: string;
  min: number;
  max: number;
  presets: string[];
  unit: string;
  disabled?: boolean;
  variant?: 'lobby' | 'room';
  onCommit: (nextVal: string) => void;
  onSelectClick?: () => void;
}

function NumberPresetControl({
  value,
  fallback,
  min,
  max,
  presets,
  unit,
  disabled = false,
  variant = 'lobby',
  onCommit,
  onSelectClick,
}: NumberPresetControlProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commitDraft = (rawText: string) => {
    const cleaned = rawText.trim();
    const n = Math.trunc(Number(cleaned));
    const next =
      cleaned !== '' && Number.isFinite(n)
        ? String(Math.max(min, Math.min(max, n)))
        : fallback;
    setDraft(next);
    if (next !== value) {
      onCommit(next);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {presets.map((pv) => {
        const active = value === pv;
        const cls =
          variant === 'room'
            ? `px-3 py-1.5 rounded-lg text-sm font-bold border whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-65 tabular-nums ${
                active
                  ? 'bg-[#f3b62d] border-[#ffe066] text-[#1c1300]'
                  : 'bg-[#0b2347] border-[#2e5f9e] text-white hover:bg-[#173d75]'
              }`
            : `px-2.5 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                active
                  ? 'bg-[#f3b62d] border-[#ffe066] text-[#1c1300]'
                  : 'bg-[#091c3a] border-[#2b5792] text-white/90 hover:bg-[#163a70]'
              }`;
        return (
          <button
            key={pv}
            type="button"
            disabled={disabled}
            onClick={() => {
              onSelectClick?.();
              setDraft(pv);
              onCommit(pv);
            }}
            className={cls}
          >
            {pv}
            {unit}
          </button>
        );
      })}
      <label className="flex items-center gap-1 text-xs text-white/80 ml-1 shrink-0">
        <span>自定义</span>
        <input
          type="number"
          min={min}
          max={max}
          disabled={disabled}
          value={draft}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const cleaned = raw.trim();
            if (cleaned !== '') {
              const n = Math.trunc(Number(cleaned));
              if (Number.isFinite(n) && n >= min && n <= max) {
                onCommit(String(n));
              }
            }
          }}
          onBlur={() => commitDraft(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft(draft);
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          className={
            variant === 'room'
              ? 'w-16 px-2 py-1.5 rounded-lg bg-[#091c3a] border border-[#2e5f9e] focus:border-[#ffe066] focus:outline-none text-white text-sm text-center font-bold tabular-nums disabled:opacity-65'
              : 'w-16 px-2 py-0.5 rounded-md bg-[#091c3a] border border-[#2b5792] focus:border-[#ffe066] focus:outline-none text-white text-xs text-center font-bold tabular-nums'
          }
        />
      </label>
    </div>
  );
}

function formatRankLabel(r: number): string {
  if (r > 14) return '过A';
  if (r === 14) return 'A';
  if (r === 13) return 'K';
  if (r === 12) return 'Q';
  if (r === 11) return 'J';
  return String(r);
}

function matchProgressLabel(gid: string, st: Record<string, unknown>): string {
  const mr = Number(st.round ?? 1);
  if (st.series_mode) {
    const sr = Number(st.series_round ?? 1);
    const stotal = Number(st.series_total ?? 1);
    const seriesPrefix = stotal > 1 ? `第${sr}/${stotal}局` : `第${sr}局`;
    if (gid === 'tuolaji' || gid === 'wintractor') {
      const lvs = (st.levels as number[]) ?? [2, 2];
      const tgt = formatRankLabel(Number(st.target_lv ?? 14));
      return `${seriesPrefix} · 第${Number(st.rounds ?? 0) + 1}副（${formatRankLabel(Number(lvs[0] ?? 2))} vs ${formatRankLabel(Number(lvs[1] ?? 2))}，过${tgt}结束）`;
    }
    if (gid === 'jx27king') {
      const lvs = (st.levels as number[]) ?? [2, 2, 2];
      const tgt = formatRankLabel(Number(st.target_lv ?? 14));
      const lvStr = lvs.map((v) => formatRankLabel(Number(v ?? 2))).join('/');
      return `${seriesPrefix} · 第${Number(st.rounds ?? 0) + 1}副（级别 ${lvStr}，过${tgt}结束）`;
    }
    if (gid === 'hearts' && Number(st.target_score ?? 0) > 0) {
      return `${seriesPrefix} · 第${Number(st.sub_round ?? 1)}副（满${Number(st.target_score)}分结束）`;
    }
    return stotal > 1 ? `第 ${sr}/${stotal} 局` : `第 ${sr} 局`;
  }
  const matchMode = String(st.match_mode ?? '');
  const matchLen = Number(st.match_len ?? 0);
  const targetWins = Number(st.target_wins ?? 0);
  if (matchMode === 'bo' && targetWins > 1) {
    return `第${mr}局 · 第${Number(st.sub_round ?? 1)}/${matchLen || '?'}盘（先赢${targetWins}盘）`;
  }
  if (matchMode === 'total' && matchLen > 1) {
    return `第${mr}局 · 第${Number(st.sub_round ?? 1)}/${matchLen}盘`;
  }
  if (matchLen > 1) {
    return `第${mr}局 · 第${Number(st.match_round ?? st.sub_round ?? 1)}/${matchLen}盘`;
  }
  const matchHands = Number(st.match_hands ?? 0);
  if (matchHands > 1) {
    return `第${mr}局 · 第${Number(st.match_hand ?? 1)}/${matchHands}手`;
  }
  if (targetWins > 1) {
    return `第${mr}局 · 第${Number(st.sub_round ?? 1)}盘（先赢${targetWins}盘）`;
  }
  return `第 ${mr} 局`;
}

export function App() {
  const snap = useSyncExternalStore(Net.subscribe, Net.getSnapshot);
  const initialSettings = useMemo(() => loadSettings(), []);

  const [selectedGame, setSelectedGame] = useState<string>(initialSettings.game);
  const [nameInput, setNameInput] = useState<string>(initialSettings.name);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(initialSettings.sfx);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(initialSettings.music);
  const [currentCat, setCurrentCat] = useState<string>('全部');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [stats, setStats] = useState<GameStatsMap>(() => loadStats());
  const [roundPtsMap, setRoundPtsMap] = useState<Record<string, string>>(() => loadRoundPtsMap());
  const [matchLenMap, setMatchLenMap] = useState<Record<string, string>>(() => loadMatchLenMap());
  const [ruleDraftMap, setRuleDraftMap] = useState<Record<string, Record<string, string>>>(() => loadRuleDraftsMap());
  const [statsOpen, setStatsOpen] = useState<boolean>(false);
  const [scoreBoardOpen, setScoreBoardOpen] = useState<boolean>(false);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [countdownRed, setCountdownRed] = useState<boolean>(false);

  const fxRef = useRef<FxLayerHandle | null>(null);
  const lastRoundRef = useRef<number>(-1);
  const lastOverRef = useRef<boolean>(false);
  const lastSubOverRef = useRef<boolean>(false);
  const lastCurRef = useRef<number>(-2);
  const lastEventRef = useRef<string>('');
  const lastCalloutSeqRef = useRef<number>(0);
  const bannerLastRef = useRef<number>(0);
  const turnStartRef = useRef<number>(Date.now());
  const lastTickRef = useRef<number>(-1);
  const prevScreenRef = useRef<string>('hall');

  const screen: 'hall' | 'room' | 'game' = snap.room
    ? snap.room.playing
      ? 'game'
      : 'room'
    : 'hall';

  // Sync initial audio & nickname once on mount, connect lobby WebSocket, and handle ?room= invite links
  useEffect(() => {
    Sfx.enabled = initialSettings.sfx;
    Music.setEnabled(initialSettings.music);
    Net.setPlayerName(initialSettings.name);
    Net.connectLobby();

    const params = new URLSearchParams(window.location.search);
    const inviteRoom = params.get('room')?.trim().toUpperCase();
    if (inviteRoom) {
      setRoomCodeInput(inviteRoom);
      Net.joinRoom(inviteRoom);
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {
        // ignore history error
      }
    }

    const unlock = () => {
      Sfx.unlock();
      Music.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [initialSettings]);

  // Persist settings on changes
  useEffect(() => {
    saveSettings({
      name: nameInput.trim() || '玩家',
      game: selectedGame,
      sfx: sfxEnabled,
      music: musicEnabled,
    });
  }, [nameInput, selectedGame, sfxEnabled, musicEnabled]);

  // Screen transition music & reset refs when leaving room
  useEffect(() => {
    Music.playTrack(screen === 'game' ? 'game' : 'hall');
    if (prevScreenRef.current !== screen && screen === 'hall') {
      lastRoundRef.current = -1;
      lastOverRef.current = false;
      lastSubOverRef.current = false;
      lastCurRef.current = -2;
      lastEventRef.current = '';
      lastCalloutSeqRef.current = 0;
      setChatOpen(false);
      setScoreBoardOpen(false);
    }
    prevScreenRef.current = screen;
  }, [screen]);

  // Auto-hide toast after 3s
  useEffect(() => {
    if (!snap.toast) return;
    const id = snap.toast.id;
    const timer = setTimeout(() => Net.clearToast(id), 3000);
    return () => clearTimeout(timer);
  }, [snap.toast]);

  // Auto-expire chat banners after 5.6s
  useEffect(() => {
    if (snap.chats.length === 0) return;
    const timers = snap.chats
      .filter((c) => c.id !== undefined)
      .map((c) => setTimeout(() => Net.removeChat(c.id!), 5800));
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [snap.chats]);

  // Game state SFX, FX animations, stats update, and turn timer reset
  useEffect(() => {
    const st = snap.state;
    if (!st) return;
    turnStartRef.current = Date.now();
    lastTickRef.current = -1;

    const rd = Number(st.round ?? 0);
    const over = Boolean(st.over ?? false);
    const subOver = Boolean(st.sub_over ?? false);
    const cur = Number(st.current_seat ?? -1);
    const ev = String(st.event ?? '');
    const me = Net.mySeat();

    const maybeTurnBanner = () => {
      const now = Date.now();
      if (now - bannerLastRef.current < 2500) return;
      bannerLastRef.current = now;
      const seats = snap.room?.seats ?? [];
      const active = seats.filter((s) => s.kind !== 'empty').length;
      if (active >= 2) {
        fxRef.current?.banner('轮到你了！');
      }
    };

    const co = st.callout as { seq?: number; kind?: string } | null | undefined;
    const coSeq = co && typeof co.seq === 'number' ? co.seq : 0;

    if (rd !== lastRoundRef.current) {
      lastRoundRef.current = rd;
      lastOverRef.current = over;
      lastSubOverRef.current = subOver;
      lastCurRef.current = cur;
      lastEventRef.current = ev;
      lastCalloutSeqRef.current = coSeq;
      Sfx.play(cur === me && me >= 0 ? 'turn' : 'start');
      if (cur === me && me >= 0 && !over && !subOver) {
        maybeTurnBanner();
      }
      return;
    }

    let playedCalloutSfx = false;
    if (coSeq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = coSeq;
      const ck = String(co?.kind ?? 'info');
      if (ck === 'bomb') {
        Sfx.play('bomb');
        playedCalloutSfx = true;
      } else if (ck === 'hu') {
        Sfx.play('hu');
        playedCalloutSfx = true;
      } else if (ck === 'alert') {
        Sfx.play('alert');
        playedCalloutSfx = true;
      } else if (ck === 'trump') {
        Sfx.play('turn');
        playedCalloutSfx = true;
      }
    }

    if (over && !lastOverRef.current) {
      const seriesMode = Boolean(st.series_mode);
      const isSeriesMid = seriesMode && Boolean(st.series_sub_over);
      const winners = Array.isArray(st.winners) ? (st.winners as number[]) : [];
      if (isSeriesMid) {
        const sr = Number(st.series_round ?? 1);
        const stotal = Number(st.series_total ?? 1);
        Sfx.play(me >= 0 && winners.includes(me) ? 'win' : 'end');
        fxRef.current?.banner(`第 ${sr}/${stotal} 局结束`);
      } else {
        const finalWinners = seriesMode
          ? Array.isArray(st.series_winners)
            ? (st.series_winners as number[])
            : winners
          : winners;
        const winLabel = seriesMode && Number(st.series_total ?? 1) > 1 ? '整轮胜利！' : '整局胜利！';
        const endLabel = seriesMode && Number(st.series_total ?? 1) > 1 ? '本轮结束' : '游戏结束';
        if (me >= 0 && finalWinners.includes(me)) {
          Sfx.play('win');
          fxRef.current?.celebrate(true, winLabel);
        } else if (me >= 0 && finalWinners.length > 0) {
          Sfx.play('lose');
          fxRef.current?.celebrate(false, '再接再厉');
        } else {
          Sfx.play('end');
          fxRef.current?.celebrate(false, endLabel);
        }

        const gid = String(st.game_id ?? '');
        if (me >= 0 && gid) {
          const hist = snap.room?.round_history ?? [];
          const latest = hist.length > 0 ? hist[hist.length - 1] : undefined;
          const seriesScoresMap = st.series_scores as Record<string, number> | undefined;
          const delta =
            seriesMode && seriesScoresMap
              ? Number(seriesScoresMap[String(me)] ?? 0)
              : latest && latest.round === rd
                ? Number(latest.deltas[String(me)] ?? 0)
                : 0;
          setStats((prev) => {
            const curStat = prev[gid] ?? [0, 0, 0];
            const next: GameStatsMap = {
              ...prev,
              [gid]: [
                curStat[0] + 1,
                curStat[1] + (finalWinners.includes(me) ? 1 : 0),
                (curStat[2] ?? 0) + delta,
              ],
            };
            saveStats(next);
            return next;
          });
        }
      }
    } else if (subOver && !lastSubOverRef.current) {
      const hw = Array.isArray(st.hand_winners)
        ? (st.hand_winners as number[])
        : typeof st.hand_winner === 'number' && st.hand_winner >= 0
          ? [st.hand_winner]
          : [];
      Sfx.play(me >= 0 && hw.includes(me) ? 'win' : 'end');
    } else if (!over && !subOver && cur === me && me >= 0 && (lastCurRef.current !== me || lastSubOverRef.current)) {
      Sfx.play('turn');
      maybeTurnBanner();
    } else if (ev !== lastEventRef.current && !playedCalloutSfx) {
      Sfx.play('card');
    }

    lastOverRef.current = over;
    lastSubOverRef.current = subOver;
    lastCurRef.current = cur;
    lastEventRef.current = ev;
  }, [snap.state, snap.room]);

  // Turn countdown display & low-time tick sound
  useEffect(() => {
    if (screen !== 'game' || !snap.state || !snap.room) {
      setCountdownLeft(null);
      setCountdownRed(false);
      return;
    }

    const updateTimer = () => {
      const st = snap.state;
      const room = snap.room;
      if (!st || !room) {
        setCountdownLeft(null);
        return;
      }
      const tt = Number(st.turn_time ?? 0);
      const cur = Number(st.current_seat ?? -1);
      const over = Boolean(st.over ?? false);
      const subOver = Boolean(st.sub_over ?? false);
      const activeSeat = cur >= 0 && cur < room.seats.length ? room.seats[cur] : null;
      const vis =
        tt > 0 &&
        cur >= 0 &&
        !over &&
        !subOver &&
        activeSeat !== null &&
        activeSeat.kind === 'human' &&
        !activeSeat.auto;

      if (!vis) {
        setCountdownLeft(null);
        setCountdownRed(false);
        return;
      }

      const left = Math.max(0, Math.ceil(tt - (Date.now() - turnStartRef.current) / 1000));
      const me = Net.mySeat();
      const isRed = cur === me && left <= 5;
      if (isRed && left > 0 && left !== lastTickRef.current) {
        Sfx.play('tick');
      }
      lastTickRef.current = left;
      setCountdownLeft(left);
      setCountdownRed(isRed);
    };

    updateTimer();
    const timer = setInterval(updateTimer, 200);
    return () => clearInterval(timer);
  }, [screen, snap.state, snap.room]);

  const clickSfx = () => Sfx.play('click');

  const statText = (gid: string): string => {
    const v = stats[gid];
    if (!v || v[0] === 0) return '还没玩过';
    const pts = v[2] ?? 0;
    const ptsTag = pts >= 0 ? `+${pts}` : `${pts}`;
    return `玩${v[0]}局 赢${v[1]} · ${ptsTag}分`;
  };

  const totalStats = useMemo(() => {
    let played = 0;
    let won = 0;
    let points = 0;
    for (const [p, w, pts] of Object.values(stats)) {
      played += p;
      won += w;
      points += pts ?? 0;
    }
    return { played, won, points };
  }, [stats]);

  const selectedDef = getGame(selectedGame);
  const selectedStat = stats[selectedGame] ?? [0, 0, 0];
  const selectedCountCfg = getMatchCountConfig(selectedGame);
  const selectedRoundPts = roundPtsMap[selectedGame] ?? defaultRoundPoints(selectedGame);
  const selectedMatchLen = matchLenMap[selectedGame] ?? selectedCountCfg.defaultVal;
  const selectedRuleValues = useMemo(
    () => ({
      ...defaultRules(selectedGame),
      ...(ruleDraftMap[selectedGame] ?? {}),
      round_points: selectedRoundPts,
      [selectedCountCfg.key]: selectedMatchLen,
    }),
    [selectedGame, ruleDraftMap, selectedRoundPts, selectedCountCfg.key, selectedMatchLen],
  );
  const updateSelectedRule = (key: string, val: string) => {
    setRuleDraftMap((prev) => {
      const next = {
        ...prev,
        [selectedGame]: {
          ...(prev[selectedGame] ?? {}),
          [key]: val,
        },
      };
      saveRuleDraftsMap(next);
      return next;
    });
  };
  const updateSelectedRoundPts = (val: string) => {
    const n = Math.trunc(Number(val));
    const nextVal = Number.isFinite(n) && n >= 1 ? String(Math.min(9999, n)) : defaultRoundPoints(selectedGame);
    setRoundPtsMap((prev) => {
      const next = { ...prev, [selectedGame]: nextVal };
      saveRoundPtsMap(next);
      return next;
    });
  };
  const updateSelectedMatchLen = (val: string) => {
    const n = Math.trunc(Number(val));
    const nextVal = Number.isFinite(n) && n >= 1 ? String(Math.min(99, n)) : selectedCountCfg.defaultVal;
    setMatchLenMap((prev) => {
      const next = { ...prev, [selectedGame]: nextVal };
      saveMatchLenMap(next);
      return next;
    });
  };
  const selectedStatLine =
    selectedStat[0] > 0
      ? `战绩：${selectedStat[0]}局 胜${selectedStat[1]}局（胜率${Math.round((100 * selectedStat[1]) / Math.max(1, selectedStat[0]))}%）· ${(selectedStat[2] ?? 0) >= 0 ? '+' : ''}${selectedStat[2] ?? 0}分`
      : '暂无战绩，立即开局';

  const visibleGames = useMemo(
    () =>
      GAMES.filter((g) => {
        if (currentCat === '全部') return true;
        return gameIcon(g.id)[1] === currentCat;
      }),
    [currentCat],
  );

  const handleNameChange = (val: string) => {
    setNameInput(val);
    Net.setPlayerName(val);
  };

  const handleSendChat = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    Net.sendChat(clean);
    setChatInput('');
    setChatOpen(false);
  };

  const roomGameDef = snap.room ? getGame(snap.room.game_id) : undefined;
  const gameDef = snap.state ? getGame(String(snap.state.game_id ?? '')) : roomGameDef;
  const mySeat = Net.mySeat();
  const seatNames = Net.seatNames();
  const isAuto = Net.seatAuto(mySeat);
  const isHost = Net.isHost();
  const gameOver = Boolean(snap.state?.over);
  const seriesMode = Boolean(snap.state?.series_mode);
  const seriesSubOver = Boolean(snap.state?.series_sub_over);
  const seriesRound = Number(snap.state?.series_round ?? 1);
  const seriesTotal = Number(snap.state?.series_total ?? 1);

  return (
    <div className="relative w-full h-full overflow-hidden text-white flex flex-col">
      {screen !== 'game' && (
        <WebGLAmbientStage
          theme={screen === 'room' ? 'room' : 'hall'}
          mode="backdrop"
          className="fixed inset-0 w-full h-full z-0"
        />
      )}

      {/* ======================= HALL SCREEN (QQ游戏大厅布局) ======================= */}
      {screen === 'hall' && (
        <div className="qpl-hall-shell relative z-10 gap-2 p-1.5 sm:p-2 md:p-3">
          {/* QQ Hall Top Toolbar */}
          <header className="qpl-topbar flex flex-wrap items-center gap-1.5 sm:gap-3 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 shrink-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <img
                src="./icon.svg"
                alt="棋牌乐"
                className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-lg border border-[#ffe066]/60 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h1 className="text-base sm:text-xl md:text-2xl font-bold text-[#ffe066] tracking-wide leading-tight whitespace-nowrap">
                    棋牌乐游戏大厅
                  </h1>
                  <span className="hidden md:inline text-xs text-[#9ec7ff] whitespace-nowrap">
                    {readyCount()} 款经典棋牌休闲游戏
                  </span>
                </div>
                <p className="qpl-compact-desc hidden sm:block text-xs text-white/75 truncate">
                  经典对战 · 单机练习 · 联机好友房
                </p>
              </div>
            </div>

            <div className="flex-1" />

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="text-xs md:text-sm text-[#d6e7ff] hidden xl:inline tabular-nums whitespace-nowrap">
                {totalStats.played > 0
                  ? `总战绩 ${totalStats.played}局 ${totalStats.won}胜 · 积分 ${totalStats.points >= 0 ? '+' : ''}${totalStats.points}`
                  : '还没有战绩'}
              </span>

              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setStatsOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-sm font-medium cursor-pointer transition-colors whitespace-nowrap"
              >
                我的战绩
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !sfxEnabled;
                  setSfxEnabled(next);
                  Sfx.enabled = next;
                  if (next) Sfx.play('start');
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors border whitespace-nowrap ${
                  sfxEnabled
                    ? 'bg-[#1b4b8f] border-[#ffe066]/70 text-white'
                    : 'bg-[#091a36] border-[#25497a] text-white/55'
                }`}
              >
                音效 {sfxEnabled ? '开' : '关'}
              </button>

              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  const next = !musicEnabled;
                  setMusicEnabled(next);
                  Music.setEnabled(next);
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors border whitespace-nowrap ${
                  musicEnabled
                    ? 'bg-[#1b4b8f] border-[#ffe066]/70 text-white'
                    : 'bg-[#091a36] border-[#25497a] text-white/55'
                }`}
              >
                音乐 {musicEnabled ? '开' : '关'}
              </button>

              <label className="flex items-center gap-1.5 text-sm">
                <span className="text-[#9ec7ff] whitespace-nowrap">昵称</span>
                <input
                  type="text"
                  maxLength={12}
                  value={nameInput}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="w-28 md:w-36 px-2.5 py-1 rounded-lg bg-[#081730] border border-[#3263a4] focus:border-[#ffe066] focus:outline-none text-white text-sm"
                />
              </label>
            </div>
          </header>

          {/* QQ Hall 3-Column Body: Left Tree + Center Showcase/Launch + Right Room Table List */}
          <div className="qpl-hall-body gap-2 sm:gap-3">
            {/* Left Sidebar: QQ Category & Quick Game List */}
            <aside className="qpl-panel qpl-hall-sidebar shrink-0 rounded-xl p-2.5 flex-col gap-2">
              <div className="text-xs font-bold text-[#ffe066] px-2 py-1 border-b border-[#244b82] flex items-center justify-between">
                <span>游戏分类目录</span>
                <span className="text-[#8cb9f5] tabular-nums">{readyCount()}款</span>
              </div>
              <div className="space-y-1 shrink-0">
                {CATS.map((cat) => {
                  const active = currentCat === cat;
                  const count = GAMES.filter(
                    (g) => g.ready && (cat === '全部' || gameIcon(g.id)[1] === cat),
                  ).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        clickSfx();
                        setCurrentCat(cat);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-[#f3b62d] to-[#d99b18] text-[#1f1500] font-bold shadow'
                          : 'bg-[#102b54] hover:bg-[#193e77] text-white/90 border border-[#234a80]'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`text-xs tabular-nums ${active ? 'text-[#3b2800]' : 'text-[#8cb9f5]'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="text-xs font-bold text-[#9ec7ff] px-2 pt-1 border-t border-[#244b82] shrink-0">
                快捷列表（点选切换）
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
                {visibleGames
                  .filter((g) => g.ready)
                  .map((g) => {
                    const [glyph, , hexColor] = gameIcon(g.id);
                    const isSel = selectedGame === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          clickSfx();
                          setSelectedGame(g.id);
                        }}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-sm cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-[#1e5094] border border-[#ffe066] text-[#ffe066] font-bold'
                            : 'hover:bg-[#133363] text-white/85 border border-transparent'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                          style={{ backgroundColor: hexColor }}
                        >
                          {glyph === '🚜' ? '拖' : glyph.slice(0, 1)}
                        </span>
                        <span className="truncate flex-1">{g.name}</span>
                      </button>
                    );
                  })}
              </div>
            </aside>

            {/* Center Area: Mobile Cat Tabs + Showcase Grid + Quick Rule/Launch Dock */}
            <section className="qpl-hall-center gap-2">
              {/* Mobile/tablet/short-window category tabs */}
              <div className="qpl-hall-tabs flex-wrap gap-1.5 shrink-0">
                {CATS.map((cat) => {
                  const active = currentCat === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        clickSfx();
                        setCurrentCat(cat);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#f3b62d] text-[#1c1300] font-bold shadow'
                          : 'bg-[#123364] hover:bg-[#1b488a] border border-[#2c5c9e] text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Game card grid */}
              <div className="qpl-hall-grid rounded-xl bg-[#081933]/75 border border-[#28538e]/85 p-1.5 sm:p-2.5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.45)]">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-1.5 sm:gap-2.5">
                  {visibleGames.map((g) => (
                    <GameCard
                      key={g.id}
                      game={g}
                      statText={statText(g.id)}
                      selected={selectedGame === g.id}
                      onSelect={() => {
                        clickSfx();
                        setSelectedGame(g.id);
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Selected game detail, quick rules & QQ launch dock */}
              {selectedDef && (
                <div className="qpl-panel qpl-hall-dock rounded-xl p-2 sm:p-3 gap-2 sm:gap-3 shrink-0">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 className="text-base sm:text-lg md:text-xl font-bold text-[#ffe066] whitespace-nowrap">
                        {selectedDef.name} ·{' '}
                        {(() => {
                          const n = selectedDef.seats ?? 0;
                          const mn = selectedDef.min_players ?? n;
                          return mn === n ? `${n}人` : `${mn}~${n}人`;
                        })()}
                      </h2>
                      <span className="text-xs md:text-sm text-[#9ec7ff] tabular-nums">{selectedStatLine}</span>
                    </div>
                    <p className="qpl-compact-desc text-xs md:text-sm text-white/90 mt-1 leading-relaxed line-clamp-2">
                      {selectedDef.desc}
                    </p>

                    {/* Quick rule selectors + score + match count */}
                    <div className="mt-1.5 space-y-1 text-sm">
                      {(selectedDef.rules ?? []).filter((r) => r.key !== 'timer').length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          {(selectedDef.rules ?? [])
                            .filter((r) => r.key !== 'timer')
                            .slice(0, 3)
                            .map((rule) => (
                              <label key={rule.key} className="flex items-center gap-1 text-xs md:text-sm">
                                <span className="text-[#ffe066] font-semibold whitespace-nowrap">
                                  {rule.label}：
                                </span>
                                <select
                                  value={selectedRuleValues[rule.key] ?? rule.default}
                                  onChange={(e) => {
                                    clickSfx();
                                    updateSelectedRule(rule.key, e.target.value);
                                  }}
                                  className="max-w-[200px] sm:max-w-[240px] px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md bg-[#081730] border border-[#2f60a2] focus:border-[#ffe066] focus:outline-none text-white text-xs md:text-sm cursor-pointer"
                                >
                                  {rule.options.map(([val, optLabel]) => (
                                    <option key={val} value={val}>
                                      {optLabel}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs md:text-sm text-[#ffe066] font-semibold whitespace-nowrap">
                            {isMultiplierScoreGame(selectedGame) ? '每盘底分：' : '每盘计分：'}
                          </span>
                          <NumberPresetControl
                            value={selectedRoundPts}
                            fallback={defaultRoundPoints(selectedGame)}
                            min={1}
                            max={9999}
                            presets={SCORE_PRESETS}
                            unit={isMultiplierScoreGame(selectedGame) ? '倍' : '分'}
                            onSelectClick={clickSfx}
                            onCommit={updateSelectedRoundPts}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs md:text-sm text-[#ffe066] font-semibold whitespace-nowrap">
                            {selectedCountCfg.label}：
                          </span>
                          <NumberPresetControl
                            value={selectedMatchLen}
                            fallback={selectedCountCfg.defaultVal}
                            min={1}
                            max={99}
                            presets={selectedCountCfg.presets}
                            unit={selectedCountCfg.unit}
                            onSelectClick={clickSfx}
                            onCommit={updateSelectedMatchLen}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="qpl-dock-actions gap-1.5 shrink-0">
                    <div className="qpl-dock-selected-label text-xs font-bold text-[#ffe066] truncate">
                      已选：{selectedDef.name}
                    </div>
                    <div className="qpl-dock-btn-group">
                      <button
                        type="button"
                        onClick={() => {
                          clickSfx();
                          Net.hostRoom(selectedGame, selectedRuleValues, true);
                        }}
                        className="qpl-btn-gold qpl-dock-btn py-2 sm:py-2.5 px-3 sm:px-4 rounded-lg font-bold text-sm sm:text-base whitespace-nowrap cursor-pointer"
                      >
                        {selectedDef.seats === 1 ? '开始单机游戏' : '单机游戏（电脑桌）'}
                      </button>
                      {selectedDef.seats !== 1 && (
                        <button
                          type="button"
                          disabled={snap.creatingRoom || snap.joiningRoom}
                          onClick={() => {
                            clickSfx();
                            Net.hostRoom(selectedGame, selectedRuleValues, false);
                          }}
                          className="qpl-btn-navy qpl-dock-btn py-2 sm:py-2.5 px-3 sm:px-4 rounded-lg disabled:opacity-60 font-semibold text-sm sm:text-base whitespace-nowrap cursor-pointer disabled:cursor-wait"
                        >
                          {snap.creatingRoom ? '正在创建联机房间…' : '创建联机房间'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Right Column: Online QQ Tables / Rooms */}
            <aside className="qpl-panel qpl-hall-tables shrink-0 rounded-xl p-2.5 sm:p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#244b82] shrink-0">
                <h2 className="text-lg font-bold text-[#ffe066] whitespace-nowrap">在线游戏桌</h2>
                <div className="flex items-center gap-2">
                  <span className={`text-xs whitespace-nowrap ${snap.connected ? 'text-[#7bed9f]' : 'text-[#ffe066]'}`}>
                    {snap.connected ? '大厅已连接' : '连接大厅中…'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clickSfx();
                      Net.refreshRooms();
                    }}
                    className="px-2 py-0.5 rounded bg-[#133568] hover:bg-[#1c4b8f] border border-[#3569ad] text-[11px] text-[#c4ddff] cursor-pointer whitespace-nowrap"
                  >
                    {snap.connected ? '刷新' : '重连'}
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
                {snap.rooms.length === 0 ? (
                  <p className="text-sm text-white/75 leading-relaxed pt-2">
                    当前暂无公开游戏桌…
                    <br />
                    点击中间「创建联机房间」，或输入好友 6 位房间号直接上桌。
                  </p>
                ) : (
                  snap.rooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-2 rounded-lg bg-[#102b54] border border-[#2b5896] px-2.5 py-2"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-white truncate">{r.room}</div>
                        <div className="text-xs text-[#9ec7ff] truncate mt-0.5 tabular-nums">
                          {r.game_name} · {r.players}/{r.seats}人
                          {r.playing ? '（对局中）' : '（等待中）'} · {r.id}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={snap.joiningRoom || snap.creatingRoom}
                        onClick={() => {
                          clickSfx();
                          Net.joinRoom(r.id);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1e5aa8] hover:bg-[#2870cc] disabled:opacity-60 border border-[#4c89d9] font-semibold text-xs cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        上桌
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-1.5 shrink-0">
                <input
                  type="text"
                  maxLength={8}
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      clickSfx();
                      Net.joinRoom(roomCodeInput);
                    }
                  }}
                  placeholder="输入房号如 A1B2C3"
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#081730] border border-[#2f60a2] focus:border-[#ffe066] focus:outline-none text-white text-sm"
                />
                <button
                  type="button"
                  disabled={snap.joiningRoom || snap.creatingRoom}
                  onClick={() => {
                    clickSfx();
                    Net.joinRoom(roomCodeInput);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#1e5aa8] hover:bg-[#2870cc] disabled:opacity-60 border border-[#4c89d9] font-semibold text-sm cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {snap.joiningRoom ? '加入中…' : '加入'}
                </button>
              </div>

              <p className="text-[11.5px] text-[#8cb9f5]/85 leading-relaxed shrink-0">
                支持桌面端与手机浏览器同桌联机，发房间号给好友即可入座开局。
              </p>
            </aside>
          </div>
        </div>
      )}

      {/* ======================= ROOM SCREEN ======================= */}
      {screen === 'room' && snap.room && (
        <div className="qpl-room-shell relative z-10 gap-2 sm:gap-2.5 p-2 sm:p-3 md:p-4">
          <div className="qpl-topbar shrink-0 rounded-xl px-3 sm:px-4 py-2 sm:py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-xl md:text-2xl font-bold text-[#ffe066]">
                {snap.room.title}
              </h1>
              {snap.mode !== 'offline' ? (
                <>
                  <span className="px-2.5 py-0.5 rounded bg-[#14532d]/90 border border-[#4ade80]/60 text-[#86efac] text-xs md:text-sm font-bold whitespace-nowrap">
                    {isHost ? '联机房间创建成功 · 已公布到大厅' : '已连接联机房间'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clickSfx();
                      if (navigator.clipboard && snap.room) {
                        navigator.clipboard.writeText(snap.room.id).catch(() => {});
                      }
                      Net.showToast(`房间号 ${snap.room?.id} 已复制`);
                    }}
                    className="px-3 py-1 rounded-lg bg-[#f3b62d]/20 border border-[#ffe066] text-[#ffe066] text-xs sm:text-sm font-bold cursor-pointer hover:bg-[#f3b62d]/30 whitespace-nowrap tabular-nums"
                  >
                    房间号：{snap.room.id}（复制）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clickSfx();
                      if (snap.room) {
                        const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${snap.room.id}`;
                        if (navigator.clipboard) {
                          navigator.clipboard.writeText(inviteUrl).catch(() => {});
                        }
                        Net.showToast(`邀请链接已复制（含房号 ${snap.room.id}）`);
                      }
                    }}
                    className="px-3 py-1 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#4c89d9] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    复制邀请链接
                  </button>
                </>
              ) : (
                <span className="px-2.5 py-0.5 rounded bg-[#133568] border border-[#3f75bf] text-[#c4ddff] text-xs font-semibold whitespace-nowrap">
                  单机电脑桌
                </span>
              )}
            </div>
            <p className="qpl-compact-desc text-xs sm:text-sm md:text-base text-[#c4ddff] mt-1">
              {snap.mode === 'offline'
                ? snap.room.seats.length === 1
                  ? '单人模式：确认玩法规则后点击「开始游戏」。'
                  : '单机电脑桌：空位可设为电脑，选好玩法后点击「开始游戏」。'
                : isHost
                  ? `你是房主。当前已入座 ${snap.room.seats.filter((s) => s.kind !== 'empty').length}/${snap.room.seats.length} 人；好友可在大厅「在线游戏桌」直接点「上桌」、输入房号 ${snap.room.id}、或打开邀请链接加入。不足人数时点「开始游戏」会自动补电脑。`
                  : '已入座，等待房主设置规则并开始游戏…'}
            </p>
          </div>

          <div className="qpl-room-grid gap-2.5 sm:gap-4">
            {/* Seats */}
            <div className="qpl-panel qpl-room-pane rounded-xl p-2.5 sm:p-4 flex flex-col gap-2">
              <h2 className="text-xl font-bold text-[#ffe066] border-b border-[#244b82] pb-2">牌桌座位</h2>
              <div className="space-y-2.5">
                {snap.room.seats.map((s, idx) => {
                  let label = '';
                  if (s.kind === 'human') {
                    label = s.name;
                    if (idx === 0) label += '（房主）';
                    if (idx === mySeat) label += '（你）';
                  } else if (s.kind === 'bot') {
                    label = `[电脑] ${s.name}`;
                  } else {
                    label = '空位（等待加入）';
                  }

                  return (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2.5 rounded-lg bg-[#112d58]/90 border border-[#2d5da1]/80 px-3 py-2"
                    >
                      <CartoonAvatar
                        seed={avatarSeedForSeat(idx, s.name)}
                        size={30}
                        isSelf={idx === mySeat}
                        dimmed={s.kind === 'empty'}
                      />
                      <span className="w-16 text-base font-semibold text-[#9ec7ff]">
                        座位{idx + 1}
                      </span>
                      <span
                        className={`flex-1 min-w-[140px] text-base font-medium ${
                          s.kind === 'empty' ? 'text-white/50' : 'text-white'
                        }`}
                      >
                        {label}
                      </span>
                      {isHost && idx > 0 && (
                        <div className="flex gap-2">
                          {s.kind !== 'bot' && (
                            <button
                              type="button"
                              onClick={() => {
                                clickSfx();
                                Net.setSeatKind(idx, 'bot');
                              }}
                              className="qpl-btn-navy px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap"
                            >
                              设为电脑
                            </button>
                          )}
                          {s.kind !== 'empty' && (
                            <button
                              type="button"
                              onClick={() => {
                                clickSfx();
                                Net.setSeatKind(idx, 'empty');
                              }}
                              className="qpl-btn-navy px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap"
                            >
                              {s.kind === 'human' ? '移出' : '设为空位'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rules */}
            <div className="qpl-panel qpl-room-pane rounded-xl p-2.5 sm:p-4 flex flex-col gap-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-[#ffe066] border-b border-[#244b82] pb-1.5 shrink-0">
                玩法规则与计分设置
              </h2>
              <div className="qpl-room-rules-scroll space-y-2.5 pr-1">
                {/* Universal per-round score & match count configuration */}
                <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#234a80]">
                  <label className="w-24 sm:w-32 text-sm sm:text-base text-[#ffe066] font-semibold shrink-0">
                    {isMultiplierScoreGame(snap.room.game_id) ? '底分倍率：' : '每盘计分：'}
                  </label>
                  <div className="flex-1 min-w-[140px]">
                    <NumberPresetControl
                      variant="room"
                      disabled={!isHost}
                      value={snap.room.rules.round_points ?? defaultRoundPoints(snap.room.game_id)}
                      fallback={defaultRoundPoints(snap.room.game_id)}
                      min={1}
                      max={9999}
                      presets={SCORE_PRESETS}
                      unit={isMultiplierScoreGame(snap.room.game_id) ? '倍' : '分'}
                      onSelectClick={clickSfx}
                      onCommit={(val) => Net.setRule('round_points', val)}
                    />
                  </div>
                </div>

                {(() => {
                  const roomCfg = getMatchCountConfig(snap.room.game_id);
                  const roomCountVal = snap.room.rules[roomCfg.key] ?? roomCfg.defaultVal;
                  return (
                    <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#234a80]">
                      <label className="w-24 sm:w-32 text-sm sm:text-base text-[#ffe066] font-semibold shrink-0">
                        {roomCfg.label}：
                      </label>
                      <div className="flex-1 min-w-[140px]">
                        <NumberPresetControl
                          variant="room"
                          disabled={!isHost}
                          value={roomCountVal}
                          fallback={roomCfg.defaultVal}
                          min={1}
                          max={99}
                          presets={roomCfg.presets}
                          unit={roomCfg.unit}
                          onSelectClick={clickSfx}
                          onCommit={(val) => Net.setRule(roomCfg.key, val)}
                        />
                      </div>
                    </div>
                  );
                })()}

                {(roomGameDef?.rules ?? []).map((rule) => {
                  const currentVal = snap.room?.rules[rule.key] ?? rule.default;
                  return (
                    <div key={rule.key} className="flex flex-wrap items-center gap-2">
                      <label className="w-24 sm:w-32 text-sm sm:text-base text-[#c4ddff] shrink-0">
                        {rule.label}：
                      </label>
                      <select
                        disabled={!isHost}
                        value={currentVal}
                        onChange={(e) => {
                          clickSfx();
                          Net.setRule(rule.key, e.target.value);
                        }}
                        className="flex-1 min-w-[140px] px-3 py-1.5 sm:py-2 rounded-lg bg-[#081730] border border-[#2e5f9e] focus:border-[#ffe066] focus:outline-none text-white text-sm md:text-base disabled:opacity-65 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {rule.options.map(([val, optLabel]) => (
                          <option key={val} value={val}>
                            {optLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
              {(snap.room.round_history?.length ?? 0) > 0 && (
                <div className="rounded-lg bg-[#081730] border border-[#244b82] px-3 py-2 text-sm text-white/90 flex flex-wrap items-center gap-3 shrink-0 tabular-nums">
                  <span className="text-[#ffe066] font-bold">
                    已赛 {snap.room.round_history?.length ?? 0} 盘累计：
                  </span>
                  {snap.room.seats.map((s, idx) => {
                    if (s.kind === 'empty') return null;
                    const tot = Number(snap.room?.scores[String(idx)] ?? 0);
                    return (
                      <span key={idx}>
                        {s.name}:{' '}
                        <strong className={tot >= 0 ? 'text-[#7bed9f]' : 'text-[#ff7675]'}>
                          {tot >= 0 ? `+${tot}` : tot}分
                        </strong>
                      </span>
                    );
                  })}
                </div>
              )}
              {roomGameDef?.desc && (
                <div className="text-xs md:text-sm text-[#c4ddff]/90 leading-relaxed shrink-0 pt-2 border-t border-[#234a80] space-y-1">
                  <p>{roomGameDef.desc}</p>
                  {roomGameDef.match_desc && (
                    <p className="text-xs text-[#ffe066]">
                      完整一局：{roomGameDef.match_desc}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="qpl-room-actions flex flex-wrap gap-2 sm:gap-3">
            {isHost && (
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  Net.startGame();
                }}
                className="qpl-btn-gold flex-1 sm:flex-none sm:min-w-[160px] py-2 sm:py-3 px-4 sm:px-6 rounded-lg text-base sm:text-lg font-bold cursor-pointer whitespace-nowrap"
              >
                开始游戏
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clickSfx();
                Net.leaveRoom();
              }}
              className="qpl-btn-navy flex-1 sm:flex-none sm:min-w-[120px] py-2 sm:py-3 px-4 sm:px-5 rounded-lg text-base sm:text-lg font-semibold cursor-pointer whitespace-nowrap"
            >
              离开房间
            </button>
            <button
              type="button"
              onClick={() => {
                clickSfx();
                setChatOpen(true);
              }}
              className="qpl-btn-navy flex-1 sm:flex-none sm:min-w-[120px] py-2 sm:py-3 px-4 sm:px-5 rounded-lg text-base sm:text-lg font-semibold cursor-pointer whitespace-nowrap"
            >
              快捷聊天
            </button>
          </div>
        </div>
      )}

      {/* ======================= GAME SCREEN ======================= */}
      {screen === 'game' && snap.state && (
        <div className="relative z-10 flex-1 min-h-0 flex flex-col gap-1 sm:gap-1.5 p-1 sm:p-2 md:p-3">
          {/* Top game bar (QQ Navy & Gold) */}
          <div className="qpl-topbar rounded-xl px-2 sm:px-3 py-1 sm:py-1.5 flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="text-sm sm:text-lg md:text-xl font-bold text-[#ffe066] shrink-0 whitespace-nowrap">
              {gameDef?.name ?? ''}
            </span>
            {(() => {
              const statusFull =
                (isAuto ? '[托管中] ' : '') +
                getStatusText(
                  String(snap.state.game_id ?? snap.room?.game_id ?? ''),
                  snap.state,
                  mySeat,
                  seatNames,
                );
              return (
                <span
                  title={statusFull}
                  className="flex-1 min-w-[120px] text-xs md:text-base text-white/95 leading-snug line-clamp-1 md:line-clamp-2"
                >
                  {statusFull}
                </span>
              );
            })()}

            {countdownLeft !== null && (
              <span
                className={`text-xs sm:text-base md:text-xl font-bold min-w-[64px] sm:min-w-[84px] text-center tabular-nums whitespace-nowrap ${
                  countdownRed ? 'text-[#ff6b6b]' : 'text-[#ffe066]'
                }`}
              >
                倒计时 {countdownLeft}s
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
              {mySeat >= 0 && !gameOver && (
                <button
                  type="button"
                  onClick={() => {
                    clickSfx();
                    Net.setAuto(!isAuto);
                  }}
                  className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs md:text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap border ${
                    isAuto
                      ? 'bg-[#f3b62d] border-[#ffe066] text-[#211500]'
                      : 'bg-[#1b4b8f] hover:bg-[#235cad] border-[#3f75bf] text-white'
                  }`}
                >
                  {isAuto ? '取消托管' : '托管'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setScoreBoardOpen(true);
                }}
                className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-xs md:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                每盘计分
              </button>

              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setChatOpen(true);
                }}
                className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-xs md:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                聊天
              </button>

              {isHost && gameOver && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      clickSfx();
                      Net.startGame();
                    }}
                    className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg bg-[#f3b62d] hover:bg-[#ffd15c] border border-[#ffe899] text-[#211500] text-xs md:text-sm font-bold whitespace-nowrap cursor-pointer tabular-nums"
                  >
                    {seriesSubOver
                      ? `继续下一局 (${seriesRound + 1}/${seriesTotal})`
                      : seriesMode && seriesTotal > 1
                        ? '再来一轮'
                        : '再来一局'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clickSfx();
                      Net.backToRoom();
                    }}
                    className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    返回房间
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  Net.leaveRoom();
                }}
                className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-xs md:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                离开
              </button>
            </div>
          </div>

          {/* Live Match Scoreboard Strip */}
          {snap.room && (
            <div className="rounded-xl bg-[#091c38]/90 border border-[#28538e] px-2.5 sm:px-3 py-1 sm:py-1.5 flex items-center justify-between gap-2 text-xs md:text-sm shrink-0 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <span className="px-1.5 sm:px-2 py-0.5 rounded bg-[#f3b62d]/15 border border-[#f3b62d]/45 text-[#ffe066] font-bold tabular-nums">
                  {matchProgressLabel(
                    String(snap.state.game_id ?? snap.room.game_id),
                    snap.state,
                  )}
                </span>
                <span className="hidden sm:inline text-[#9ec7ff] tabular-nums">
                  {isMultiplierScoreGame(snap.room.game_id) ? '底分倍率' : '每盘分值'}：
                  <strong className="text-[#ffe066]">
                    {snap.room.rules.round_points ?? defaultRoundPoints(snap.room.game_id)}
                    {isMultiplierScoreGame(snap.room.game_id) ? '倍' : '分'}
                  </strong>
                </span>
                <span className="hidden sm:inline text-white/25">|</span>
                <div className="flex items-center gap-2 sm:gap-3 tabular-nums">
                  {snap.room.seats.map((s, idx) => {
                    if (s.kind === 'empty') return null;
                    const tot = Number(snap.room?.scores[String(idx)] ?? 0);
                    const hist = snap.room?.round_history ?? [];
                    const lastEntry = hist.length > 0 ? hist[hist.length - 1] : undefined;
                    const lastDelta =
                      lastEntry && lastEntry.round === Number(snap.state?.round ?? 0)
                        ? Number(lastEntry.deltas[String(idx)] ?? 0)
                        : null;
                    return (
                      <span
                        key={idx}
                        className={`flex items-center gap-1 ${
                          idx === mySeat ? 'text-[#ffe066] font-bold' : 'text-white/90'
                        }`}
                      >
                        <CartoonAvatar
                          seed={avatarSeedForSeat(idx, s.name)}
                          size={16}
                          isSelf={idx === mySeat}
                        />
                        <span>{s.name}:</span>
                        <span className={tot > 0 ? 'text-[#7bed9f]' : tot < 0 ? 'text-[#ff7675]' : 'text-white'}>
                          {tot > 0 ? `+${tot}` : tot}分
                        </span>
                        {lastDelta !== null && (
                          <span className="hidden md:inline text-[11px] text-white/65">
                            ({lastDelta >= 0 ? `+${lastDelta}` : lastDelta})
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setScoreBoardOpen(true);
                }}
                className="text-xs text-[#ffe066] hover:underline cursor-pointer shrink-0 whitespace-nowrap"
              >
                {(snap.room.round_history?.length ?? 0) > 0
                  ? `查看 ${snap.room.round_history?.length} 盘记录 ▸`
                  : '计分规则 / 记录 ▸'}
              </button>
            </div>
          )}

          {/* Game board / table viewport */}
          {snap.room && (
            <div className="flex-1 min-h-0 relative rounded-xl overflow-hidden border border-[#d4a640]/35 bg-[#160d07] shadow-[inset_0_0_24px_rgba(0,0,0,0.6),0_10px_28px_rgba(0,0,0,0.45)]">
              <GameViewSwitch
                gameId={String(snap.state.game_id ?? snap.room.game_id)}
                state={snap.state}
                room={snap.room}
                mySeat={mySeat}
                names={seatNames}
              />
              <WebGLAmbientStage
                theme={webglThemeForGame(String(snap.state.game_id ?? snap.room.game_id))}
                mode="overlay"
                className="absolute inset-0 w-full h-full z-20 pointer-events-none"
              />
              {gameOver && seriesSubOver && (() => {
                const gidNow = String(snap.state.game_id ?? snap.room.game_id);
                const posCls = ['solitaire', 'spider', 'freecell', 'minesweeper', 'wintractor'].includes(gidNow)
                  ? 'top-11'
                  : ['texas', 'niuniu', 'zjh', 'blackjack'].includes(gidNow)
                    ? 'bottom-3'
                    : ['doudizhu', 'paodekuai', 'mahjong', 'tuolaji', 'jx27king', 'hearts'].includes(gidNow)
                      ? 'bottom-[40%]'
                      : 'top-3';
                return (
                <div
                  className={`qpl-callout absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-xl px-4 py-2 ${posCls}`}
                >
                  <span className="text-sm md:text-base font-bold text-[#ffe066] whitespace-nowrap tabular-nums">
                    第 {seriesRound}/{seriesTotal} 局结束
                  </span>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        clickSfx();
                        Net.startGame();
                      }}
                      className="qpl-btn-gold px-3.5 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      继续第 {seriesRound + 1}/{seriesTotal} 局
                    </button>
                  ) : (
                    <span className="text-xs md:text-sm text-white/85 whitespace-nowrap">
                      等待房主开始第 {seriesRound + 1}/{seriesTotal} 局…
                    </span>
                  )}
                </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ======================= CHAT FLOATING STACK ======================= */}
      {snap.chats.length > 0 && (
        <div className="fixed top-20 right-4 w-[min(420px,calc(100vw-2rem))] flex flex-col gap-1.5 pointer-events-none z-30">
          {snap.chats.map((c) => (
            <div
              key={c.id}
              className="qpl-callout rounded-lg px-3.5 py-2 text-base"
            >
              <span className="font-semibold text-[#ffe066]">{c.name}：</span>
              <span>{c.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* ======================= CENTER BOTTOM TOAST ======================= */}
      {snap.toast && (
        <div className="qpl-callout fixed bottom-10 left-1/2 -translate-x-1/2 max-w-[min(780px,calc(100vw-2rem))] rounded-xl px-5 py-3 text-lg text-center pointer-events-none z-50">
          {snap.toast.text}
        </div>
      )}

      {/* ======================= STATS MODAL ======================= */}
      {statsOpen && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center p-3 sm:p-4 z-50"
          onClick={() => setStatsOpen(false)}
        >
          <div
            className="qpl-modal w-full max-w-[660px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl p-4 sm:p-5 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl sm:text-2xl font-bold text-[#ffe066]">我的战绩与积分</h2>
            <div className="max-h-[380px] overflow-y-auto pr-1">
              <div className="grid grid-cols-5 gap-x-3 gap-y-2 text-sm md:text-base tabular-nums">
                <div className="text-[#ffe066] font-semibold">游戏</div>
                <div className="text-[#ffe066] font-semibold">局数</div>
                <div className="text-[#ffe066] font-semibold">胜</div>
                <div className="text-[#ffe066] font-semibold">胜率</div>
                <div className="text-[#ffe066] font-semibold">累计积分</div>
                {(() => {
                  const rows = GAMES.filter((g) => (stats[g.id]?.[0] ?? 0) > 0);
                  if (rows.length === 0) {
                    return (
                      <div className="col-span-5 text-white/80 py-4">
                        还没有战绩，去玩一局吧
                      </div>
                    );
                  }
                  return rows.map((g) => {
                    const [played, won, pts = 0] = stats[g.id];
                    const rate = Math.round((100 * won) / Math.max(1, played));
                    return (
                      <div key={g.id} className="contents">
                        <div className="truncate">{g.name}</div>
                        <div>{played}</div>
                        <div>{won}</div>
                        <div>{rate}%</div>
                        <div className={pts >= 0 ? 'text-[#7bed9f] font-semibold' : 'text-[#ff7675] font-semibold'}>
                          {pts >= 0 ? `+${pts}` : pts}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setStats({});
                  saveStats({});
                  setStatsOpen(false);
                  Net.showToast('战绩已清空');
                }}
                className="px-5 py-2 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-base font-semibold cursor-pointer"
              >
                清空战绩
              </button>
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setStatsOpen(false);
                }}
                className="px-5 py-2 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-base font-semibold cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= ROUND SCOREBOARD MODAL ======================= */}
      {scoreBoardOpen && snap.room && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center p-3 sm:p-4 z-50"
          onClick={() => setScoreBoardOpen(false)}
        >
          <div
            className="qpl-modal w-full max-w-[720px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl p-4 sm:p-5 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const scoreCfg = getMatchCountConfig(snap.room.game_id);
              const scoreCountVal = snap.room.rules[scoreCfg.key] ?? scoreCfg.defaultVal;
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl font-bold text-[#ffe066]">
                      每盘计分记录 · {gameDef?.name ?? ''}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-white/85 tabular-nums">
                      <span>
                        对局设定：
                        <strong className="text-[#ffe066]">
                          {scoreCountVal}
                          {scoreCfg.unit}
                        </strong>
                      </span>
                      <span>
                        每盘计分：
                        <strong className="text-[#ffe066]">
                          {snap.room.rules.round_points ?? defaultRoundPoints(snap.room.game_id)}
                          {isMultiplierScoreGame(snap.room.game_id) ? '倍' : '分'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {isHost && gameOver && (
                    <div className="space-y-2 rounded-lg bg-[#081730] border border-[#2c5997] px-3 py-2.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[#ffe066] font-semibold">调整下一盘计分：</span>
                        <NumberPresetControl
                          value={snap.room.rules.round_points ?? defaultRoundPoints(snap.room.game_id)}
                          fallback={defaultRoundPoints(snap.room.game_id)}
                          min={1}
                          max={9999}
                          presets={SCORE_PRESETS}
                          unit={isMultiplierScoreGame(snap.room.game_id) ? '倍' : '分'}
                          onSelectClick={clickSfx}
                          onCommit={(val) => Net.setRule('round_points', val)}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[#ffe066] font-semibold">调整{scoreCfg.label}：</span>
                        <NumberPresetControl
                          value={scoreCountVal}
                          fallback={scoreCfg.defaultVal}
                          min={1}
                          max={99}
                          presets={scoreCfg.presets}
                          unit={scoreCfg.unit}
                          onSelectClick={clickSfx}
                          onCommit={(val) => Net.setRule(scoreCfg.key, val)}
                        />
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="max-h-[340px] overflow-auto rounded-lg bg-[#081730] border border-[#2c5997] p-3">
              {(() => {
                const activeSeats = snap.room.seats
                  .map((s, idx) => ({ s, idx }))
                  .filter((x) => x.s.kind !== 'empty');
                const hist = snap.room.round_history ?? [];
                return (
                  <table className="w-full text-sm md:text-base text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-[#2c5997] text-[#ffe066]">
                        <th className="py-1.5 pr-3">盘次</th>
                        {activeSeats.map(({ s, idx }) => (
                          <th key={idx} className="py-1.5 px-2">
                            {s.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {hist.map((entry) => (
                        <tr key={entry.round} className="border-b border-[#1c3d70]">
                          <td className="py-1.5 pr-3 text-white/85 font-semibold">第{entry.round}盘</td>
                          {activeSeats.map(({ idx }) => {
                            const d = Number(entry.deltas[String(idx)] ?? 0);
                            return (
                              <td
                                key={idx}
                                className={`py-1.5 px-2 font-semibold ${
                                  d > 0 ? 'text-[#7bed9f]' : d < 0 ? 'text-[#ff7675]' : 'text-white/75'
                                }`}
                              >
                                {d > 0 ? `+${d}` : d}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {!gameOver && (
                        <tr className="border-b border-[#1c3d70] bg-white/5">
                          <td className="py-1.5 pr-3 text-[#ffe066] font-semibold">
                            第{Number(snap.state?.round ?? hist.length + 1)}盘
                          </td>
                          {activeSeats.map(({ idx }) => (
                            <td key={idx} className="py-1.5 px-2 text-white/60 text-xs">
                              进行中…
                            </td>
                          ))}
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="font-bold text-white bg-[#0d274f]">
                        <td className="py-2 pr-3 text-[#ffe066]">累计总分</td>
                        {activeSeats.map(({ idx }) => {
                          const tot = Number(snap.room?.scores[String(idx)] ?? 0);
                          return (
                            <td
                              key={idx}
                              className={`py-2 px-2 ${
                                tot > 0 ? 'text-[#7bed9f]' : tot < 0 ? 'text-[#ff7675]' : 'text-white'
                              }`}
                            >
                              {tot > 0 ? `+${tot}` : tot}分
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table>
                );
              })()}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  setScoreBoardOpen(false);
                }}
                className="px-5 py-2 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-base font-semibold cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= QUICK CHAT MODAL ======================= */}
      {chatOpen && snap.mode !== 'none' && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center p-3 sm:p-4 z-50"
          onClick={() => setChatOpen(false)}
        >
          <div
            className="qpl-modal w-full max-w-[680px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl p-4 sm:p-5 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-2xl font-bold text-[#ffe066]">快捷聊天</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CHAT_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    clickSfx();
                    handleSendChat(phrase);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#14376c] hover:bg-[#1d4c91] border border-[#2c5c9e] text-left text-sm md:text-base cursor-pointer transition-colors"
                >
                  {phrase}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                maxLength={30}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendChat(chatInput);
                }}
                placeholder="自己输入（最多30个字）"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#081730] border border-[#2e5f9e] focus:border-[#ffe066] focus:outline-none text-white text-base"
              />
              <button
                type="button"
                onClick={() => {
                  clickSfx();
                  handleSendChat(chatInput);
                }}
                className="px-5 py-2 rounded-lg bg-[#1b4b8f] hover:bg-[#235cad] border border-[#3f75bf] text-base font-semibold cursor-pointer"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= FX CANVAS OVERLAY ======================= */}
      <FxLayer ref={fxRef} />
    </div>
  );
}

export default App;
