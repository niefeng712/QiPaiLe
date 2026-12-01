import { Sfx } from '../audio/Sfx';
import { getGame } from '../shared/GameRegistry';
import { CHAT_PHRASES, RoomEngine, type RoomEventMsg } from '../shared/RoomEngine';
import type { ChatMessage, PublicRoomSummary, RoomData } from '../shared/types';

export { CHAT_PHRASES };

export type NetMode = 'none' | 'offline' | 'host' | 'client';

export interface NetSnapshot {
  mode: NetMode;
  myPeer: number;
  playerName: string;
  room: RoomData | null;
  state: Record<string, unknown> | null;
  rooms: PublicRoomSummary[];
  toast: { id: number; text: string } | null;
  chats: ChatMessage[];
  connected: boolean;
  creatingRoom: boolean;
  joiningRoom: boolean;
}

class NetClientStore {
  private mode: NetMode = 'none';
  private myPeer = 0;
  private playerName = '玩家';
  private room: RoomData | null = null;
  private state: Record<string, unknown> | null = null;
  private rooms: PublicRoomSummary[] = [];
  private toast: { id: number; text: string } | null = null;
  private chats: ChatMessage[] = [];
  private connected = false;
  private creatingRoom = false;
  private joiningRoom = false;

  private offlineEngine: RoomEngine | null = null;
  private ws: WebSocket | null = null;
  private pendingOnOpen: (() => void) | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private createTimer: ReturnType<typeof setTimeout> | null = null;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private toastSeq = 1;
  private chatSeq = 1;
  private rejectReason = '';
  private listeners = new Set<() => void>();
  private snapshotCache: NetSnapshot | null = null;

  constructor() {
    this.updateSnapshot();
  }

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getSnapshot = (): NetSnapshot => {
    if (!this.snapshotCache) {
      this.updateSnapshot();
    }
    return this.snapshotCache!;
  };

  private emit(): void {
    this.updateSnapshot();
    for (const cb of this.listeners) cb();
  }

  private updateSnapshot(): void {
    this.snapshotCache = {
      mode: this.mode,
      myPeer: this.myPeer,
      playerName: this.playerName,
      room: this.room,
      state: this.state,
      rooms: this.rooms,
      toast: this.toast,
      chats: this.chats,
      connected: this.connected,
      creatingRoom: this.creatingRoom,
      joiningRoom: this.joiningRoom,
    };
  }

  setPlayerName(name: string): void {
    this.playerName = name.trim().slice(0, 12) || '玩家';
    this.emit();
  }

  showToast(text: string): void {
    if (!text) return;
    this.toast = { id: this.toastSeq++, text };
    this.emit();
  }

  clearToast(id: number): void {
    if (this.toast && this.toast.id === id) {
      this.toast = null;
      this.emit();
    }
  }

  removeChat(id: number): void {
    this.chats = this.chats.filter((c) => c.id !== id);
    this.emit();
  }

  isHost(): boolean {
    return this.mode === 'host' || this.mode === 'offline';
  }

  mySeat(): number {
    if (!this.room) return -1;
    return this.room.seats.findIndex((s) => s.kind === 'human' && s.peer === this.myPeer);
  }

  seatNames(): string[] {
    if (!this.room) return [];
    return this.room.seats.map((s) => (s.kind === 'empty' ? '空位' : s.name));
  }

  seatAuto(seat: number): boolean {
    if (!this.room || seat < 0 || seat >= this.room.seats.length) return false;
    return Boolean(this.room.seats[seat].auto);
  }

  private clearActionTimers(): void {
    if (this.createTimer) {
      clearTimeout(this.createTimer);
      this.createTimer = null;
    }
    if (this.joinTimer) {
      clearTimeout(this.joinTimer);
      this.joinTimer = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  refreshRooms(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ t: 'list_rooms' }));
        return;
      } catch {
        // fall through to reconnect
      }
    }
    this.connectLobby(true);
  }

  connectLobby(forceReconnect = false): void {
    if (typeof window === 'undefined') return;
    const { protocol, hostname, port } = window.location;
    if (
      protocol === 'file:' ||
      protocol === 'capacitor:' ||
      (hostname === 'localhost' && !port)
    ) {
      if (this.creatingRoom || this.joiningRoom) {
        this.clearActionTimers();
        this.creatingRoom = false;
        this.joiningRoom = false;
        this.pendingOnOpen = null;
        this.mode = 'none';
        this.showToast('当前为本地离线环境，无法连接联机服务器');
        this.emit();
      }
      return;
    }
    if (forceReconnect && this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      this.connected = false;
      this.clearHeartbeat();
      try {
        oldWs.close();
      } catch {
        // ignore
      }
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const proto = protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    } catch {
      this.connected = false;
      this.clearActionTimers();
      this.creatingRoom = false;
      this.joiningRoom = false;
      this.pendingOnOpen = null;
      this.mode = 'none';
      this.showToast('无法连接联机服务器，请确认服务正常运行');
      this.emit();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.clearHeartbeat();
      this.heartbeatTimer = setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ t: 'ping' }));
          } catch {
            // ignore
          }
        }
      }, 20_000);
      this.emit();
      if (this.pendingOnOpen) {
        const fn = this.pendingOnOpen;
        this.pendingOnOpen = null;
        fn();
      } else {
        try {
          ws.send(JSON.stringify({ t: 'list_rooms' }));
        } catch {
          // ignore
        }
      }
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (this.creatingRoom || this.joiningRoom) {
        this.clearActionTimers();
        const wasCreate = this.creatingRoom;
        this.creatingRoom = false;
        this.joiningRoom = false;
        this.pendingOnOpen = null;
        this.mode = 'none';
        this.showToast(wasCreate ? '创建联机房间失败：无法连接到联机服务器' : '加入房间失败：无法连接到联机服务器');
        this.emit();
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      this.clearHeartbeat();
      if (this.mode === 'host' || this.mode === 'client' || this.creatingRoom || this.joiningRoom) {
        const wasCreate = this.creatingRoom && !this.room;
        const reason =
          this.rejectReason ||
          (wasCreate ? '创建联机房间失败：服务器连接已断开' : '与联机服务器的连接已断开');
        this.resetRoomState();
        this.showToast(reason);
      } else {
        this.emit();
      }
      this.reconnectTimer = setTimeout(() => {
        this.connectLobby();
      }, 2500);
    };
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    const t = String(msg.t ?? '');
    if (t === 'pong') return;
    if (t === 'rooms') {
      this.rooms = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomSummary[]) : [];
      this.emit();
      return;
    }
    if (t === 'left') {
      const reason = String(msg.reason ?? '');
      this.resetRoomState();
      if (reason) this.showToast(reason);
      return;
    }
    if (t === 'room_closed') {
      const closedId = String(msg.room_id ?? '');
      if (closedId && this.room && closedId !== this.room.id) {
        return;
      }
      const reason = String(msg.reason ?? '房间已关闭');
      this.resetRoomState();
      this.showToast(reason);
      return;
    }
    this.handleRoomEvent(msg as unknown as RoomEventMsg);
  }

  private handleRoomEvent(msg: RoomEventMsg): void {
    switch (msg.t) {
      case 'welcome':
        this.myPeer = msg.peer;
        this.emit();
        break;
      case 'room': {
        const wasCreating = this.creatingRoom;
        const wasJoining = this.joiningRoom;
        this.clearActionTimers();
        this.creatingRoom = false;
        this.joiningRoom = false;
        this.room = msg.room;
        if (!msg.room.playing) {
          this.state = null;
        }
        if (wasCreating) {
          this.showToast(`联机房间创建成功！房间号：${msg.room.id}`);
        } else if (wasJoining) {
          this.showToast(`已成功加入房间 ${msg.room.id}`);
        }
        this.emit();
        break;
      }
      case 'state':
        this.state = msg.state;
        this.emit();
        break;
      case 'toast':
        this.showToast(msg.text);
        break;
      case 'reject':
        this.clearActionTimers();
        this.creatingRoom = false;
        this.joiningRoom = false;
        this.rejectReason = msg.reason;
        this.showToast(msg.reason);
        if (this.mode === 'client' || !this.room) {
          this.resetRoomState();
        } else {
          this.emit();
        }
        break;
      case 'chat':
        Sfx.play('chat');
        this.chats = [
          ...this.chats.slice(-4),
          { seat: msg.seat, name: msg.name, text: msg.text, id: this.chatSeq++ },
        ];
        this.emit();
        break;
    }
  }

  hostRoom(gameId: string, rules: Record<string, string>, offline: boolean): boolean {
    if (this.creatingRoom || this.joiningRoom) {
      this.showToast('正在处理联机请求，请稍候…');
      return false;
    }
    const g = getGame(gameId);
    if (!g || !g.ready) {
      this.showToast('这个游戏还没上线');
      return false;
    }
    this.resetRoomState();
    this.rejectReason = '';
    if (offline) {
      this.mode = 'offline';
      this.myPeer = 1;
      try {
        this.offlineEngine = new RoomEngine(
          'OFFLINE',
          gameId,
          this.playerName,
          1,
          rules,
          true,
          {
            sendToPeer: (_peer, ev) => this.handleRoomEvent(ev),
            broadcast: (ev) => this.handleRoomEvent(ev),
          },
        );
        this.offlineEngine.broadcastRoom();
      } catch (err) {
        this.showToast((err as Error).message || '创建失败');
        this.resetRoomState();
        return false;
      }
      return true;
    }

    this.mode = 'host';
    this.myPeer = 0;
    this.creatingRoom = true;
    const payload = JSON.stringify({
      t: 'host',
      game_id: gameId,
      name: this.playerName,
      rules,
    });
    const sendHost = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(payload);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    this.createTimer = setTimeout(() => {
      if (this.creatingRoom && !this.room) {
        this.resetRoomState();
        this.showToast('创建联机房间超时：未收到服务器响应，正在重连大厅…');
        this.connectLobby(true);
      }
    }, 7000);

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (sendHost()) {
        this.showToast('正在创建联机房间…');
      } else {
        this.pendingOnOpen = () => {
          sendHost();
        };
        this.connectLobby(true);
        this.showToast('连接已重置，正在重新创建联机房间…');
      }
    } else {
      this.pendingOnOpen = () => {
        sendHost();
      };
      this.connectLobby();
      this.showToast('正在连接联机大厅并创建房间…');
    }
    this.emit();
    return true;
  }

  joinRoom(roomId: string): void {
    const clean = roomId.trim().toUpperCase();
    if (!clean) {
      this.showToast('请输入房间号或点击右侧房间加入');
      return;
    }
    if (this.creatingRoom || this.joiningRoom) {
      this.showToast('正在处理联机请求，请稍候…');
      return;
    }
    this.resetRoomState();
    this.rejectReason = '';
    this.mode = 'client';
    this.joiningRoom = true;
    const payload = JSON.stringify({
      t: 'join',
      room_id: clean,
      name: this.playerName,
    });
    const sendJoin = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(payload);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    this.joinTimer = setTimeout(() => {
      if (this.joiningRoom && !this.room) {
        this.resetRoomState();
        this.showToast(`加入房间 ${clean} 超时：服务器未响应`);
        this.connectLobby(true);
      }
    }, 7000);

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (!sendJoin()) {
        this.pendingOnOpen = () => {
          sendJoin();
        };
        this.connectLobby(true);
      }
    } else {
      this.pendingOnOpen = () => {
        sendJoin();
      };
      this.connectLobby();
    }
    this.showToast(`正在加入房间 ${clean}…`);
    this.emit();
  }

  leaveRoom(): void {
    const was = this.mode;
    if ((was === 'host' || was === 'client') && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ t: 'leave' }));
      } catch {
        // ignore
      }
    }
    this.resetRoomState();
  }

  private resetRoomState(): void {
    this.clearActionTimers();
    if (this.offlineEngine) {
      this.offlineEngine.destroy();
      this.offlineEngine = null;
    }
    this.pendingOnOpen = null;
    this.creatingRoom = false;
    this.joiningRoom = false;
    this.mode = 'none';
    this.myPeer = 0;
    this.room = null;
    this.state = null;
    this.chats = [];
    this.emit();
  }

  private send(msg: Record<string, unknown>): void {
    if (this.mode === 'offline' && this.offlineEngine) {
      this.offlineEngine.handleMessage(1, msg);
    } else if ((this.mode === 'host' || this.mode === 'client') && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        this.showToast('发送指令失败：网络未连接');
      }
    }
  }

  sendAction(action: Record<string, unknown>): void {
    this.send({ t: 'action', a: action });
  }

  setSeatKind(seat: number, kind: 'bot' | 'empty'): void {
    this.send({ t: 'seat', seat, kind });
  }

  setRule(key: string, value: string): void {
    this.send({ t: 'rule', key, value });
  }

  startGame(): void {
    this.send({ t: 'start' });
  }

  backToRoom(): void {
    this.send({ t: 'to_room' });
  }

  sendChat(text: string): void {
    this.send({ t: 'chat', text });
  }

  setAuto(on: boolean): void {
    this.send({ t: 'auto', on });
  }
}

export const Net = new NetClientStore();
