import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type { CharacterId, GameState, PlayerInput } from './src/game/types.ts';
import { CHARACTER_STATS } from './src/game/constants.ts';
import { createInitialGameState, startNextRound, stepGameState } from './src/game/engine.ts';
import { computeBotInput, createEmptyInput, type BotMemory } from './src/game/bot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface LobbyMember {
  id: string;
  name: string;
  character: CharacterId;
  ready: boolean;
  connected: boolean;
  ws: WebSocket | null;
}

interface Room {
  code: string;
  hostId: string;
  botCount: number;
  members: LobbyMember[];
  status: 'LOBBY' | 'IN_MATCH';
  gameState: GameState | null;
  pendingInputs: Record<string, PlayerInput>;
  botMemories: Record<string, BotMemory>;
  tickHandle: ReturnType<typeof setInterval> | null;
  lastTickMs: number;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string | null; playerId: string }>();

let clientSeq = 1;
function genPlayerId(): string {
  clientSeq += 1;
  return `p_${Date.now().toString(36)}_${clientSeq}`;
}

function genRoomCode(): string {
  for (let i = 0; i < 40; i++) {
    const code = String(10000 + Math.floor(Math.random() * 90000));
    if (!rooms.has(code)) return code;
  }
  return String(10000 + Math.floor(Math.random() * 90000));
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Skyfighter';
  const trimmed = raw.trim().slice(0, 18);
  return trimmed.length > 0 ? trimmed : 'Skyfighter';
}

function sanitizeChar(raw: unknown): CharacterId {
  if (raw === 'cleric' || raw === 'knight' || raw === 'merchant' || raw === 'scout') {
    return raw;
  }
  return 'cleric';
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastLobby(room: Room): void {
  const payload = {
    type: 'lobby_state',
    roomCode: room.code,
    hostId: room.hostId,
    botCount: room.botCount,
    status: room.status,
    members: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      character: m.character,
      ready: m.ready,
      connected: m.connected,
    })),
  };
  for (const m of room.members) {
    sendJson(m.ws, payload);
  }
}

function broadcastGameState(room: Room): void {
  if (!room.gameState) return;
  const payload = JSON.stringify({
    type: 'game_state',
    state: room.gameState,
  });
  for (const m of room.members) {
    if (m.ws && m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(payload);
    }
  }
}

function stopRoomLoop(room: Room): void {
  if (room.tickHandle) {
    clearInterval(room.tickHandle);
    room.tickHandle = null;
  }
}

function cleanupEmptyRoom(room: Room): void {
  const anyConnected = room.members.some((m) => m.connected);
  if (!anyConnected) {
    stopRoomLoop(room);
    rooms.delete(room.code);
  }
}

function removeMemberFromRoom(room: Room, playerId: string): void {
  room.members = room.members.filter((m) => m.id !== playerId);
  if (room.members.length === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === playerId) {
    const nextHost = room.members.find((m) => m.connected) ?? room.members[0];
    room.hostId = nextHost.id;
    nextHost.ready = true;
  }
  if (room.status === 'LOBBY') {
    broadcastLobby(room);
  } else {
    cleanupEmptyRoom(room);
  }
}

function startRoomMatch(room: Room): void {
  stopRoomLoop(room);
  const botClasses: CharacterId[] = ['knight', 'scout', 'merchant', 'cleric'];
  const botNames = ['IronBot', 'GaleBot', 'GildedBot', 'HaloBot'];

  const seeds = room.members.map((m) => ({
    id: m.id,
    name: m.name,
    character: m.character,
    isBot: false,
  }));

  const maxBots = Math.max(0, Math.min(3, room.botCount));
  const totalCap = 4;
  const botsToAdd = Math.min(maxBots, Math.max(0, totalCap - seeds.length));

  room.botMemories = {};
  for (let i = 0; i < botsToAdd; i++) {
    const botId = `bot_${i + 1}`;
    const char = botClasses[i % botClasses.length];
    seeds.push({
      id: botId,
      name: botNames[i % botNames.length],
      character: char,
      isBot: true,
    });
    room.botMemories[botId] = {
      decisionTimer: 0,
      targetX: 0,
      targetY: 0,
      wanderDir: i % 2 === 0 ? 1 : -1,
      stuckTimer: 0,
      lastX: 0,
    };
  }

  room.status = 'IN_MATCH';
  room.pendingInputs = {};
  room.gameState = createInitialGameState('pvp', seeds, room.code);
  room.lastTickMs = Date.now();

  broadcastLobby(room);
  broadcastGameState(room);

  room.tickHandle = setInterval(() => {
    if (!room.gameState) return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.008, (now - room.lastTickMs) / 1000));
    room.lastTickMs = now;

    const tickInputs: Record<string, PlayerInput> = {};

    for (const p of room.gameState.players) {
      if (p.isBot) {
        const mem = room.botMemories[p.id];
        if (mem) {
          tickInputs[p.id] = computeBotInput(room.gameState, p, dt, mem);
        }
      } else {
        const buffered = room.pendingInputs[p.id];
        if (buffered) {
          tickInputs[p.id] = { ...buffered };
          // Consume edge-triggered action flags
          buffered.jumpPressed = false;
          buffered.punchPressed = false;
          buffered.buildPressed = false;
          buffered.bombPressed = false;
          buffered.abilityPressed = false;
          buffered.spinPressed = false;
        }
      }
    }

    stepGameState(room.gameState, tickInputs, dt);
    broadcastGameState(room);
  }, 1000 / 30);
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = genPlayerId();
    socketMeta.set(ws, { roomCode: null, playerId });
    sendJson(ws, { type: 'welcome', playerId });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const type = msg.type;

      if (type === 'create_room') {
        if (meta.roomCode && rooms.has(meta.roomCode)) {
          removeMemberFromRoom(rooms.get(meta.roomCode)!, meta.playerId);
        }
        const code = genRoomCode();
        const name = sanitizeName(msg.name);
        const character = sanitizeChar(msg.character);
        const botCount =
          typeof msg.botCount === 'number' ? Math.max(0, Math.min(3, Math.floor(msg.botCount))) : 0;

        const room: Room = {
          code,
          hostId: meta.playerId,
          botCount,
          members: [
            {
              id: meta.playerId,
              name,
              character,
              ready: true,
              connected: true,
              ws,
            },
          ],
          status: 'LOBBY',
          gameState: null,
          pendingInputs: {},
          botMemories: {},
          tickHandle: null,
          lastTickMs: Date.now(),
        };
        rooms.set(code, room);
        meta.roomCode = code;
        sendJson(ws, { type: 'room_joined', roomCode: code, playerId: meta.playerId });
        broadcastLobby(room);
        return;
      }

      if (type === 'join_room') {
        const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim() : '';
        if (!/^\d{5}$/.test(code)) {
          sendJson(ws, { type: 'error', message: 'Enter a valid 5-digit room code.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Room ${code} was not found.` });
          return;
        }
        if (room.status !== 'LOBBY') {
          sendJson(ws, { type: 'error', message: `Room ${code} is already in a match.` });
          return;
        }
        if (room.members.length >= 4) {
          sendJson(ws, { type: 'error', message: `Room ${code} is full (4/4 players).` });
          return;
        }
        if (meta.roomCode && rooms.has(meta.roomCode)) {
          removeMemberFromRoom(rooms.get(meta.roomCode)!, meta.playerId);
        }

        const already = room.members.find((m) => m.id === meta.playerId);
        if (!already) {
          room.members.push({
            id: meta.playerId,
            name: sanitizeName(msg.name),
            character: sanitizeChar(msg.character),
            ready: false,
            connected: true,
            ws,
          });
        }
        meta.roomCode = code;
        sendJson(ws, { type: 'room_joined', roomCode: code, playerId: meta.playerId });
        broadcastLobby(room);
        return;
      }

      const room = meta.roomCode ? rooms.get(meta.roomCode) : undefined;
      if (!room) return;

      if (type === 'update_lobby') {
        const member = room.members.find((m) => m.id === meta.playerId);
        if (!member) return;
        if (msg.character) member.character = sanitizeChar(msg.character);
        if (typeof msg.ready === 'boolean') member.ready = msg.ready;
        if (typeof msg.name === 'string') member.name = sanitizeName(msg.name);
        if (meta.playerId === room.hostId && typeof msg.botCount === 'number') {
          room.botCount = Math.max(0, Math.min(3, Math.floor(msg.botCount)));
        }
        broadcastLobby(room);
        return;
      }

      if (type === 'start_match') {
        if (meta.playerId !== room.hostId) return;
        const totalFighters = room.members.length + room.botCount;
        if (totalFighters < 2) {
          sendJson(ws, {
            type: 'error',
            message: 'Need at least 2 players or 1 bot to start a match.',
          });
          return;
        }
        startRoomMatch(room);
        return;
      }

      if (type === 'rematch') {
        if (meta.playerId !== room.hostId) return;
        startRoomMatch(room);
        return;
      }

      if (type === 'next_round') {
        if (meta.playerId !== room.hostId || !room.gameState) return;
        if (room.gameState.phase === 'ROUND_OVER') {
          startNextRound(room.gameState);
          broadcastGameState(room);
        }
        return;
      }

      if (type === 'return_to_lobby') {
        if (meta.playerId !== room.hostId) return;
        stopRoomLoop(room);
        room.status = 'LOBBY';
        room.gameState = null;
        broadcastLobby(room);
        return;
      }

      if (type === 'leave_room') {
        meta.roomCode = null;
        removeMemberFromRoom(room, meta.playerId);
        return;
      }

      if (type === 'player_input' && room.status === 'IN_MATCH' && msg.input) {
        const rawIn = msg.input as Partial<PlayerInput>;
        const existing = room.pendingInputs[meta.playerId] ?? createEmptyInput();
        room.pendingInputs[meta.playerId] = {
          left: Boolean(rawIn.left),
          right: Boolean(rawIn.right),
          up: Boolean(rawIn.up),
          down: Boolean(rawIn.down),
          jumpPressed: existing.jumpPressed || Boolean(rawIn.jumpPressed),
          punchPressed: existing.punchPressed || Boolean(rawIn.punchPressed),
          buildPressed: existing.buildPressed || Boolean(rawIn.buildPressed),
          bombPressed: existing.bombPressed || Boolean(rawIn.bombPressed),
          abilityPressed: existing.abilityPressed || Boolean(rawIn.abilityPressed),
          spinPressed: existing.spinPressed || Boolean(rawIn.spinPressed),
          aimX: typeof rawIn.aimX === 'number' ? rawIn.aimX : existing.aimX,
          aimY: typeof rawIn.aimY === 'number' ? rawIn.aimY : existing.aimY,
          hasAim: Boolean(rawIn.hasAim),
        };
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta || !meta.roomCode) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      if (room.status === 'LOBBY') {
        removeMemberFromRoom(room, meta.playerId);
      } else {
        const member = room.members.find((m) => m.id === meta.playerId);
        if (member) {
          member.connected = false;
          member.ws = null;
        }
        cleanupEmptyRoom(room);
      }
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, classes: Object.keys(CHARACTER_STATS) });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Skyforge Brawl server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
