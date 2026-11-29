export type SeatKind = 'human' | 'bot' | 'empty';

export interface SeatInfo {
  kind: SeatKind;
  peer: number;
  name: string;
  away: string;
  auto?: boolean;
}

export interface RoundScoreEntry {
  round: number;
  deltas: Record<string, number>;
  totals: Record<string, number>;
  winners: number[];
}

export interface RoomData {
  id: string;
  game_id: string;
  title: string;
  host: string;
  rules: Record<string, string>;
  seats: SeatInfo[];
  playing: boolean;
  scores: Record<string, number>;
  round_history?: RoundScoreEntry[];
  carry?: Record<string, unknown>;
}

export interface PublicRoomSummary {
  id: string;
  room: string;
  game_id: string;
  game_name: string;
  host: string;
  players: number;
  seats: number;
  playing: boolean;
}

export interface GameRuleOption {
  key: string;
  label: string;
  default: string;
  options: [string, string][];
}

export interface GameDefinition {
  id: string;
  name: string;
  ready: boolean;
  seats?: number;
  min_players?: number;
  counts?: number[];
  offline_seats?: number;
  desc: string;
  match_desc?: string;
  fixed?: Record<string, string>;
  rules?: GameRuleOption[];
}

export interface GameLogic {
  setup(players: number[], rules: Record<string, unknown>, round?: number): void;
  apply(seat: number, action: Record<string, unknown>): string;
  getState(): Record<string, unknown>;
  getStateFor?(seat: number): Record<string, unknown>;
  currentSeat(): number;
  isOver(): boolean;
  botAction(seat: number): Record<string, unknown>;
  botDelay(): number;
  roundScores?(): number[];
  carryOut?(): Record<string, unknown>;
  noTimer?(): boolean;
  timeoutAction?(seat: number): Record<string, unknown>;
  tick?(dt: number): boolean;
}

export interface ChatMessage {
  seat: number;
  name: string;
  text: string;
  id?: number;
}
