import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  doc,
  Firestore,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { io, Socket } from 'socket.io-client';
import { createGameState } from '../engine/rules';
import { GameState, PlayerConfig } from '../engine/types';

export interface OnlineLobbyMember {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  joinedAt: number;
}

export interface OnlineRoomDoc {
  roomCode: string;
  hostId: string;
  status: 'lobby' | 'started';
  members: OnlineLobbyMember[];
  gameState: GameState | null;
  updatedAt: number;
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

export const multiplayerBackend: 'firebase' | 'socketio' = isFirebaseConfigured
  ? 'firebase'
  : 'socketio';

let dbInstance: Firestore | null = null;
let socketInstance: Socket | null = null;

function getDb(): Firestore | null {
  if (!isFirebaseConfigured) return null;
  if (!dbInstance) {
    const app: FirebaseApp =
      getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    dbInstance = getFirestore(app);
  }
  return dbInstance;
}

function getSocket(): Socket {
  if (!socketInstance) {
    const serverUrl = import.meta.env.VITE_MULTIPLAYER_URL || undefined;
    socketInstance = io(serverUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
    });
  }
  return socketInstance;
}

function emitWithAck<T>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const sock = getSocket();
    const timer = window.setTimeout(() => {
      reject(
        new Error(
          'เชื่อมต่อเซิร์ฟเวอร์ออนไลน์ไม่สำเร็จ (กรุณาตรวจสอบว่าเปิด npm run server แล้ว)'
        )
      );
    }, 6000);

    sock.emit(
      event,
      payload,
      (res: { ok: boolean; error?: string } & Record<string, unknown>) => {
        window.clearTimeout(timer);
        if (!res?.ok) {
          reject(new Error(res?.error || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์'));
        } else {
          resolve(res as unknown as T);
        }
      }
    );
  });
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function generatePlayerId(): string {
  return `u_${Math.random().toString(36).slice(2, 10)}`;
}

export async function createOnlineRoom(
  hostId: string,
  hostName: string
): Promise<OnlineRoomDoc> {
  const db = getDb();
  if (db) {
    const roomCode = generateRoomCode();
    const room: OnlineRoomDoc = {
      roomCode,
      hostId,
      status: 'lobby',
      members: [
        {
          id: hostId,
          name: hostName.trim() || 'Host',
          isBot: false,
          connected: true,
          joinedAt: Date.now(),
        },
      ],
      gameState: null,
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'rooms', roomCode), room);
    return room;
  }

  const res = await emitWithAck<{ ok: true; room: OnlineRoomDoc }>(
    'create_room',
    { hostId, hostName }
  );
  return res.room;
}

export async function joinOnlineRoom(
  roomCodeRaw: string,
  playerId: string,
  playerName: string
): Promise<OnlineRoomDoc> {
  const roomCode = roomCodeRaw.trim().toUpperCase();
  const db = getDb();

  if (db) {
    const snap = await getDoc(doc(db, 'rooms', roomCode));
    if (!snap.exists()) throw new Error(`ไม่พบห้องรหัส "${roomCode}"`);
    const room = snap.data() as OnlineRoomDoc;
    const existing = room.members.find((m) => m.id === playerId);
    if (existing) {
      existing.connected = true;
      existing.name = playerName.trim() || existing.name;
    } else {
      if (room.status !== 'lobby') {
        throw new Error('เกมในห้องนี้เริ่มไปแล้ว ไม่สามารถเข้าร่วมใหม่ได้');
      }
      if (room.members.length >= 4) {
        throw new Error('ห้องเต็มแล้ว (สูงสุด 4 คน)');
      }
      room.members.push({
        id: playerId,
        name: playerName.trim() || `ผู้เล่น ${room.members.length + 1}`,
        isBot: false,
        connected: true,
        joinedAt: Date.now(),
      });
    }
    room.updatedAt = Date.now();
    await setDoc(doc(db, 'rooms', roomCode), room);
    return room;
  }

  const res = await emitWithAck<{ ok: true; room: OnlineRoomDoc }>(
    'join_room',
    { roomCode, playerId, playerName }
  );
  return res.room;
}

export async function addBotToOnlineRoom(room: OnlineRoomDoc): Promise<void> {
  if (room.members.length >= 4) return;
  const botNum = room.members.filter((m) => m.isBot).length + 1;
  const updated: OnlineRoomDoc = {
    ...room,
    members: [
      ...room.members,
      {
        id: `bot_${Math.random().toString(36).slice(2, 8)}`,
        name: `AI Bot #${botNum}`,
        isBot: true,
        connected: true,
        joinedAt: Date.now(),
      },
    ],
    updatedAt: Date.now(),
  };
  await saveRoomDoc(updated);
}

export async function removeMemberFromOnlineRoom(
  room: OnlineRoomDoc,
  memberId: string
): Promise<void> {
  const updated: OnlineRoomDoc = {
    ...room,
    members: room.members.filter((m) => m.id !== memberId),
    updatedAt: Date.now(),
  };
  await saveRoomDoc(updated);
}

export async function startOnlineRoomGame(
  room: OnlineRoomDoc
): Promise<GameState> {
  const configs: PlayerConfig[] = room.members.map((m, idx) => ({
    id: m.id,
    name: m.name,
    isBot: m.isBot,
    colorIdx: idx,
  }));
  const gameState = createGameState(configs, {
    mode: 'online',
    roomCode: room.roomCode,
  });
  const updated: OnlineRoomDoc = {
    ...room,
    status: 'started',
    gameState,
    updatedAt: Date.now(),
  };
  await saveRoomDoc(updated);
  return gameState;
}

export async function pushOnlineGameState(
  roomCode: string,
  gameState: GameState
): Promise<void> {
  const db = getDb();
  if (db) {
    await updateDoc(doc(db, 'rooms', roomCode), {
      gameState,
      updatedAt: Date.now(),
    });
    return;
  }

  await emitWithAck<{ ok: true }>('push_state', { roomCode, gameState });
}

export async function convertPlayerToBotOnline(
  roomCode: string,
  state: GameState,
  targetPlayerId: string
): Promise<GameState> {
  const next: GameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === targetPlayerId
        ? { ...p, isBot: true, name: `${p.name} (AI)` }
        : p
    ),
    logs: [
      `🤖 Host เปลี่ยนผู้เล่นที่หลุดเป็น AI Bot เพื่อให้เกมดำเนินต่อได้`,
      ...state.logs,
    ],
  };
  await pushOnlineGameState(roomCode, next);
  return next;
}

async function saveRoomDoc(room: OnlineRoomDoc): Promise<void> {
  const db = getDb();
  if (db) {
    await setDoc(doc(db, 'rooms', room.roomCode), room);
    return;
  }
  await emitWithAck<{ ok: true }>('save_room', { room });
}

export function subscribeToOnlineRoom(
  roomCode: string,
  onUpdate: (room: OnlineRoomDoc | null) => void,
  playerId?: string | null
): () => void {
  const db = getDb();
  if (db) {
    return onSnapshot(doc(db, 'rooms', roomCode), (snap) => {
      onUpdate(snap.exists() ? (snap.data() as OnlineRoomDoc) : null);
    });
  }

  const sock = getSocket();
  const handleUpdate = (room: OnlineRoomDoc) => {
    if (room?.roomCode === roomCode) {
      onUpdate(room);
    }
  };
  const handleConnect = () => {
    sock.emit('subscribe_room', { roomCode, playerId });
  };

  sock.on('room_update', handleUpdate);
  sock.on('connect', handleConnect);
  if (sock.connected) {
    handleConnect();
  }

  return () => {
    sock.off('room_update', handleUpdate);
    sock.off('connect', handleConnect);
  };
}
