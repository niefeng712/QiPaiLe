import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomEngine, type RoomEventMsg } from './src/shared/RoomEngine.ts';
import type { PublicRoomSummary } from './src/shared/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface PeerConn {
  id: number;
  ws: WebSocket;
  roomId: string | null;
}

interface ManagedRoom {
  id: string;
  engine: RoomEngine;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const peers = new Map<number, PeerConn>();
const rooms = new Map<string, ManagedRoom>();
let nextPeerId = 100;

function makeRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function sendRaw(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function listRooms(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const r of rooms.values()) {
    list.push(r.engine.summary());
  }
  return list;
}

function broadcastRoomList(): void {
  const payload = { t: 'rooms', rooms: listRooms() };
  for (const p of peers.values()) {
    if (!p.roomId) {
      sendRaw(p.ws, payload);
    }
  }
}

function destroyRoom(roomId: string, reason?: string, excludePeerId?: number): void {
  const managed = rooms.get(roomId);
  if (!managed) return;
  if (managed.cleanupTimer) clearTimeout(managed.cleanupTimer);
  const peerIds = managed.engine.humanPeers();
  for (const pid of peerIds) {
    const conn = peers.get(pid);
    if (conn) {
      conn.roomId = null;
      if (reason && pid !== excludePeerId) {
        sendRaw(conn.ws, { t: 'reject', reason });
        sendRaw(conn.ws, { t: 'room_closed', reason, room_id: roomId });
      }
    }
  }
  managed.engine.destroy();
  rooms.delete(roomId);
  broadcastRoomList();
}

function detachPeerFromRoom(conn: PeerConn, explicitLeave: boolean, excludeSelfNotice = false): void {
  if (!conn.roomId) return;
  const rid = conn.roomId;
  conn.roomId = null;
  const managed = rooms.get(rid);
  if (!managed) return;

  if (explicitLeave && conn.id === managed.engine.hostPeer) {
    destroyRoom(rid, '房主已离开，房间已关闭', excludeSelfNotice ? conn.id : undefined);
    return;
  }

  managed.engine.handleDisconnect(conn.id);
  const remaining = managed.engine.humanPeers();
  if (remaining.length === 0) {
    if (managed.engine.room.playing) {
      // Keep playing room briefly (90s) so disconnected players can rejoin with the same nickname
      managed.cleanupTimer = setTimeout(() => {
        const cur = rooms.get(rid);
        if (cur && cur.engine.humanPeers().length === 0) {
          destroyRoom(rid);
        }
      }, 90_000);
    } else {
      destroyRoom(rid);
    }
  } else {
    broadcastRoomList();
  }
}

async function main(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, peers: peers.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: listRooms() });
  });

  if (isProd) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = nextPeerId++;
    const conn: PeerConn = { id, ws, roomId: null };
    peers.set(id, conn);
    sendRaw(ws, { t: 'rooms', rooms: listRooms() });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const t = String(msg.t ?? '');

      if (t === 'ping') {
        sendRaw(ws, { t: 'pong' });
        return;
      }

      if (t === 'list_rooms') {
        sendRaw(ws, { t: 'rooms', rooms: listRooms() });
        return;
      }

      if (t === 'host') {
        detachPeerFromRoom(conn, true, true);
        const gameId = String(msg.game_id ?? '');
        const name = String(msg.name ?? '玩家');
        const rules = (msg.rules as Record<string, string>) ?? {};
        const roomId = makeRoomId();
        try {
          const engine = new RoomEngine(roomId, gameId, name, conn.id, rules, false, {
            sendToPeer(peer: number, ev: RoomEventMsg) {
              const target = peers.get(peer);
              if (target) sendRaw(target.ws, ev);
            },
            broadcast(ev: RoomEventMsg) {
              for (const pid of engine.humanPeers()) {
                const target = peers.get(pid);
                if (target) sendRaw(target.ws, ev);
              }
            },
            kickPeer(peer: number) {
              const target = peers.get(peer);
              if (target && target.roomId === roomId) {
                target.roomId = null;
              }
            },
            onRoomUpdated() {
              broadcastRoomList();
            },
          });
          rooms.set(roomId, { id: roomId, engine, cleanupTimer: null });
          conn.roomId = roomId;
          sendRaw(ws, { t: 'welcome', peer: conn.id, seat: 0 });
          engine.broadcastRoom();
          broadcastRoomList();
        } catch (err) {
          const reason = (err as Error).message || '创建房间失败';
          sendRaw(ws, { t: 'reject', reason });
        }
        return;
      }

      if (t === 'join') {
        detachPeerFromRoom(conn, true, true);
        const roomId = String(msg.room_id ?? '').trim().toUpperCase();
        const managed = rooms.get(roomId);
        if (!managed) {
          sendRaw(ws, { t: 'reject', reason: `找不到房间 ${roomId || '（空）'}` });
          return;
        }
        if (managed.cleanupTimer) {
          clearTimeout(managed.cleanupTimer);
          managed.cleanupTimer = null;
        }
        conn.roomId = roomId;
        const ok = managed.engine.handleHello(conn.id, String(msg.name ?? '玩家'));
        if (!ok) {
          conn.roomId = null;
        } else {
          broadcastRoomList();
        }
        return;
      }

      if (t === 'leave') {
        detachPeerFromRoom(conn, true, true);
        sendRaw(ws, { t: 'left', reason: '' });
        sendRaw(ws, { t: 'rooms', rooms: listRooms() });
        return;
      }

      if (conn.roomId) {
        const managed = rooms.get(conn.roomId);
        if (managed) {
          managed.engine.handleMessage(conn.id, msg);
        }
      }
    });

    ws.on('close', () => {
      detachPeerFromRoom(conn, false);
      peers.delete(id);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`QiPaiLe server listening on http://0.0.0.0:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
