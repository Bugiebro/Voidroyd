import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type { CharacterId, GameState, PlayerInput } from './src/game/types.ts';
import { CHARACTER_STATS } from './src/game/constants.ts';
import { createInitialGameState, startNextRound, stepGameState } from './src/game/engine.ts';
import { computeBotInput, createEmptyInput, type BotMemory } from './src/game/bot.ts';
import { createUserLoginsStore, type StoredUser } from './server/userLoginsStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.resolve(DATA_DIR, 'voidroyd-db.json');
const userLoginsStore = createUserLoginsStore(DATA_DIR);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredLeaderboardEntry {
  username: string;
  favoriteClass: CharacterId;
  matchesWon: number;
  matchesPlayed: number;
  roundsWon: number;
  kills: number;
  deaths: number;
  updatedAt: number;
}

interface VoidroydDb {
  users: Record<string, StoredUser>;
  leaderboard: Record<string, StoredLeaderboardEntry>;
}

function loadDb(): VoidroydDb {
  let legacyUsers: Record<string, StoredUser> | undefined;
  let leaderboard: Record<string, StoredLeaderboardEntry> = {};
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<VoidroydDb>;
      legacyUsers = parsed.users;
      leaderboard = parsed.leaderboard ?? {};
    }
  } catch {
    // fallback to clean db
  }
  const users = userLoginsStore.loadAllUsers(legacyUsers);
  return { users, leaderboard };
}

const db: VoidroydDb = loadDb();

function saveDb(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify({ leaderboard: db.leaderboard }, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist voidroyd-db.json:', err);
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signToken(usernameLower: string): string {
  const payload = Buffer.from(
    JSON.stringify({ u: usernameLower, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(authHeader: unknown): StoredUser | null {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: string;
      exp?: number;
    };
    if (!parsed.u || !parsed.exp || parsed.exp < Date.now()) return null;
    return db.users[parsed.u] ?? null;
  } catch {
    return null;
  }
}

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
  if (typeof raw !== 'string') return 'VoidRunner';
  const trimmed = raw.trim().slice(0, 18);
  return trimmed.length > 0 ? trimmed : 'VoidRunner';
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
  app.use(express.json({ limit: '64kb' }));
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
          bombHeld: Boolean(rawIn.bombHeld),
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

  app.post('/api/auth/register', (req, res) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPass = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[a-zA-Z0-9_]{3,18}$/.test(rawUser)) {
      res.status(400).json({
        error: 'Username must be 3 to 18 letters, numbers, or underscores.',
      });
      return;
    }
    if (rawPass.length < 4 || rawPass.length > 64) {
      res.status(400).json({
        error: 'Password must be between 4 and 64 characters.',
      });
      return;
    }

    const key = rawUser.toLowerCase();
    if (db.users[key]) {
      res.status(409).json({ error: 'That username is already registered.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(rawPass, salt);
    const now = Date.now();
    userLoginsStore.saveUserAndIndex(db.users, {
      username: rawUser,
      usernameLower: key,
      salt,
      passwordHash,
      createdAt: now,
      lastLoginAt: now,
      loginCount: 1,
    });

    const token = signToken(key);
    res.json({ token, user: { username: rawUser } });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPass = typeof req.body?.password === 'string' ? req.body.password : '';

    const key = rawUser.toLowerCase();
    const user = db.users[key];
    if (!user || !verifyPassword(rawPass, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const now = Date.now();
    user.lastLoginAt = now;
    user.lastLoginAtIso = new Date(now).toISOString();
    user.loginCount = (user.loginCount ?? 0) + 1;
    userLoginsStore.saveUserAndIndex(db.users, user);

    const token = signToken(key);
    res.json({ token, user: { username: user.username } });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = verifyToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: { username: user.username } });
  });

  app.get('/api/leaderboard', (_req, res) => {
    const entries = Object.values(db.leaderboard)
      .sort((a, b) => {
        if (b.matchesWon !== a.matchesWon) return b.matchesWon - a.matchesWon;
        if (b.roundsWon !== a.roundsWon) return b.roundsWon - a.roundsWon;
        return b.kills - a.kills;
      })
      .slice(0, 30);
    res.json({ entries });
  });

  app.post('/api/leaderboard/record', (req, res) => {
    const user = verifyToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Sign in with your username and password to submit stats.' });
      return;
    }

    const favoriteClass = sanitizeChar(req.body?.favoriteClass);
    const wonMatch = Boolean(req.body?.wonMatch);
    const roundsWon = Math.max(0, Math.min(20, Math.floor(Number(req.body?.roundsWon) || 0)));
    const kills = Math.max(0, Math.min(200, Math.floor(Number(req.body?.kills) || 0)));
    const deaths = Math.max(0, Math.min(200, Math.floor(Number(req.body?.deaths) || 0)));

    const prev = db.leaderboard[user.usernameLower];
    db.leaderboard[user.usernameLower] = {
      username: user.username,
      favoriteClass,
      matchesWon: (prev?.matchesWon ?? 0) + (wonMatch ? 1 : 0),
      matchesPlayed: (prev?.matchesPlayed ?? 0) + 1,
      roundsWon: (prev?.roundsWon ?? 0) + roundsWon,
      kills: (prev?.kills ?? 0) + kills,
      deaths: (prev?.deaths ?? 0) + deaths,
      updatedAt: Date.now(),
    };
    saveDb();

    res.json({ entry: db.leaderboard[user.usernameLower] });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, game: 'Voidroyd', activeRooms: rooms.size, classes: Object.keys(CHARACTER_STATS) });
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
    console.log(`Voidroyd server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
