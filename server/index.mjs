import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const PORT = Number(process.env.PORT || 3001);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const httpServer = http.createServer((req, res) => {
  if (!req.url) {
    res.writeHead(404);
    res.end();
    return;
  }

  // Health check endpoint
  if (req.url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }

  // Serve static production build from dist/ if it exists
  if (fs.existsSync(DIST_DIR)) {
    const cleanPath = decodeURIComponent(req.url.split('?')[0]);
    let filePath = path.join(DIST_DIR, cleanPath === '/' ? 'index.html' : cleanPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Problem Solver: Community Fix! Multiplayer Socket.io Server is running.');
});

const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Map<string, { roomCode: string, playerId: string }>} */
const socketMeta = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function broadcastRoom(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return;
  io.to(roomCode).emit('room_update', room);
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ hostId, hostName }, ack) => {
    const roomCode = generateRoomCode();
    const room = {
      roomCode,
      hostId,
      status: 'lobby',
      members: [
        {
          id: hostId,
          name: (hostName || 'Host').trim() || 'Host',
          isBot: false,
          connected: true,
          joinedAt: Date.now(),
        },
      ],
      gameState: null,
      updatedAt: Date.now(),
    };

    rooms.set(roomCode, room);
    socket.join(roomCode);
    socketMeta.set(socket.id, { roomCode, playerId: hostId });

    ack?.({ ok: true, room });
    broadcastRoom(roomCode);
  });

  socket.on('join_room', ({ roomCode: rawCode, playerId, playerName }, ack) => {
    const roomCode = String(rawCode || '').trim().toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) {
      ack?.({ ok: false, error: `ไม่พบห้องรหัส "${roomCode}"` });
      return;
    }

    const existing = room.members.find((m) => m.id === playerId);
    if (existing) {
      existing.connected = true;
      if (playerName?.trim()) existing.name = playerName.trim();
    } else {
      if (room.status !== 'lobby') {
        ack?.({ ok: false, error: 'เกมในห้องนี้เริ่มไปแล้ว ไม่สามารถเข้าร่วมใหม่ได้' });
        return;
      }
      if (room.members.length >= 4) {
        ack?.({ ok: false, error: 'ห้องเต็มแล้ว (สูงสุด 4 คน)' });
        return;
      }
      room.members.push({
        id: playerId,
        name: (playerName || '').trim() || `ผู้เล่น ${room.members.length + 1}`,
        isBot: false,
        connected: true,
        joinedAt: Date.now(),
      });
    }

    room.updatedAt = Date.now();
    socket.join(roomCode);
    socketMeta.set(socket.id, { roomCode, playerId });

    ack?.({ ok: true, room });
    broadcastRoom(roomCode);
  });

  socket.on('subscribe_room', ({ roomCode: rawCode, playerId }) => {
    const roomCode = String(rawCode || '').trim().toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) return;
    socket.join(roomCode);
    if (playerId) {
      socketMeta.set(socket.id, { roomCode, playerId });
      const member = room.members.find((m) => m.id === playerId);
      if (member && !member.connected) {
        member.connected = true;
        room.updatedAt = Date.now();
      }
    }
    socket.emit('room_update', room);
  });

  socket.on('save_room', ({ room }, ack) => {
    if (!room?.roomCode) {
      ack?.({ ok: false, error: 'Invalid room payload' });
      return;
    }
    rooms.set(room.roomCode, { ...room, updatedAt: Date.now() });
    broadcastRoom(room.roomCode);
    ack?.({ ok: true });
  });

  socket.on('push_state', ({ roomCode, gameState }, ack) => {
    const room = rooms.get(roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found' });
      return;
    }
    room.gameState = gameState;
    room.updatedAt = Date.now();
    broadcastRoom(roomCode);
    ack?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    socketMeta.delete(socket.id);
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    const member = room.members.find((m) => m.id === meta.playerId);
    if (member && !member.isBot) {
      member.connected = false;
      room.updatedAt = Date.now();
      broadcastRoom(meta.roomCode);
    }
  });
});

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

httpServer.listen(PORT, '0.0.0.0', () => {
  const ips = getLanIps();
  console.log(`\n🌐 Problem Solver Multiplayer Server running on:`);
  console.log(`   ➜ Local:   http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`   ➜ Network: http://${ip}:${PORT}`);
  }
  console.log('');
});
