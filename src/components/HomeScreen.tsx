import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  BookOpen,
  Globe,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  User,
  Users,
  Sparkles,
} from 'lucide-react';
import { CARDS_DATA } from '../engine/cards';
import { GameState, PlayerConfig } from '../engine/types';
import { OnlineSession } from '../services/storage';
import { GameCard } from './GameCard';
import { PLAYER_COLORS } from './SkillTreeBoard';

interface HomeScreenProps {
  savedLocalGame: GameState | null;
  savedOnlineSession: OnlineSession | null;
  onStartLocal: (players: PlayerConfig[]) => void;
  onResumeLocal: () => void;
  onCreateOnline: (hostName: string) => Promise<void>;
  onJoinOnline: (roomCode: string, playerName: string) => Promise<void>;
  onReconnectOnline: () => Promise<void>;
  onInspectCard: (cardId: number, face: 'front' | 'back') => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  savedLocalGame,
  savedOnlineSession,
  onStartLocal,
  onResumeLocal,
  onCreateOnline,
  onJoinOnline,
  onReconnectOnline,
  onInspectCard,
}) => {
  const initialRoomParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room')?.toUpperCase() ?? ''
      : '';

  const [tab, setTab] = useState<'local' | 'online' | 'gallery'>(
    initialRoomParam ? 'online' : 'local'
  );
  const [players, setPlayers] = useState<PlayerConfig[]>([
    { name: 'นักแก้ปัญหา 1', isBot: false, colorIdx: 0 },
    { name: 'AI บอทเมือง', isBot: true, colorIdx: 1 },
  ]);

  const [onlineName, setOnlineName] = useState('นักแก้ปัญหา');
  const [joinCode, setJoinCode] = useState(initialRoomParam);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(false);
  const [galleryStar, setGalleryStar] = useState<0 | 1 | 2 | 3>(0);
  const [galleryFace, setGalleryFace] = useState<'front' | 'back'>('front');
  const [coverErr, setCoverErr] = useState(false);

  const addPlayer = () => {
    if (players.length >= 4) return;
    setPlayers((prev) => [
      ...prev,
      {
        name: `AI บอท #${prev.length}`,
        isBot: true,
        colorIdx: prev.length,
      },
    ]);
  };

  const removePlayer = (idx: number) => {
    if (players.length <= 1) return;
    setPlayers((prev) =>
      prev.filter((_, i) => i !== idx).map((p, i) => ({ ...p, colorIdx: i }))
    );
  };

  const handleCreateOnline = async () => {
    setOnlineError(null);
    setLoadingOnline(true);
    try {
      await onCreateOnline(onlineName);
    } catch (e) {
      setOnlineError((e as Error).message);
    } finally {
      setLoadingOnline(false);
    }
  };

  const handleJoinOnline = async () => {
    setOnlineError(null);
    if (joinCode.trim().length < 4) {
      setOnlineError('กรุณากรอกรหัสห้อง 6 หลัก');
      return;
    }
    setLoadingOnline(true);
    try {
      await onJoinOnline(joinCode, onlineName);
    } catch (e) {
      setOnlineError((e as Error).message);
    } finally {
      setLoadingOnline(false);
    }
  };

  const filteredCards =
    galleryStar === 0
      ? CARDS_DATA
      : CARDS_DATA.filter((c) => c.star === galleryStar);

  return (
    <div className="min-h-screen tabletop-bg py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero Card with Box Cover Art */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl bg-white shadow-xl border border-slate-200 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr]"
        >
          {/* Left: Official Cover Art */}
          <div className="relative min-h-[260px] lg:min-h-[380px] bg-gradient-to-br from-sky-400 via-sky-500 to-emerald-500">
            {!coverErr ? (
              <img
                src="/assets/cover.jpg"
                alt="Problem Solver: Community Fix! Cover Art"
                onError={() => setCoverErr(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white text-center">
                <span className="text-6xl mb-3">🏙️</span>
                <h1 className="font-display text-3xl font-extrabold">
                  PROBLEM SOLVER: COMMUNITY FIX!
                </h1>
              </div>
            )}
            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full bg-slate-900/80 text-white text-xs font-bold backdrop-blur-sm shadow">
                v1.0 Print-Ready Edition
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-600/90 text-white text-xs font-bold backdrop-blur-sm shadow">
                32 Double-Sided Cards • 64 Artworks
              </span>
            </div>
          </div>

          {/* Right: Title & Quick Mode Selector */}
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                พลิกปัญหาเป็นโอกาส • SBO 10 & 11 Digital Board Game
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                Problem Solver:{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-600 to-emerald-600">
                  Community Fix!
                </span>
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                รับบท <strong>"นักแก้ปัญหาประจำเมือง"</strong> บริหารทรัพยากรจำกัด 110 ชิ้น
                อัปเกรดกระดานทักษะ 4 สาย และพลิกการ์ดวิกฤตสีแดงให้กลายเป็นโครงสร้างพื้นฐานสีเขียว!
              </p>

              {/* Resume Banners */}
              <div className="space-y-2 pt-1">
                {savedLocalGame && savedLocalGame.status !== 'ended' && (
                  <button
                    type="button"
                    onClick={onResumeLocal}
                    className="w-full p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-300 text-left flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <RotateCcw className="w-5 h-5 text-emerald-700 shrink-0" />
                      <div>
                        <div className="font-display font-bold text-sm text-emerald-900">
                          เล่นเกมออฟไลน์ที่ค้างไว้ต่อ
                        </div>
                        <div className="text-xs text-emerald-700">
                          {savedLocalGame.players.length} ผู้เล่น • รอบที่{' '}
                          {Math.max(1, savedLocalGame.turnNumber)} • เป้าหมาย{' '}
                          {savedLocalGame.targetVp} PT
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                      เล่นต่อ
                    </span>
                  </button>
                )}

                {savedOnlineSession && (
                  <button
                    type="button"
                    onClick={onReconnectOnline}
                    className="w-full p-3 rounded-2xl bg-sky-50 hover:bg-sky-100 border-2 border-sky-300 text-left flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Globe className="w-5 h-5 text-sky-700 shrink-0" />
                      <div>
                        <div className="font-display font-bold text-sm text-sky-900">
                          เชื่อมต่อห้องออนไลน์เดิม ({savedOnlineSession.roomCode})
                        </div>
                        <div className="text-xs text-sky-700">
                          ชื่อผู้เล่น: {savedOnlineSession.playerName}
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-sky-600 text-white text-xs font-bold">
                      Reconnect
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-100 rounded-2xl">
              <button
                type="button"
                onClick={() => setTab('local')}
                className={`py-2.5 px-3 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                  tab === 'local'
                    ? 'bg-white text-slate-900 shadow'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-4 h-4" />
                เล่นออฟไลน์ / AI
              </button>
              <button
                type="button"
                onClick={() => setTab('online')}
                className={`py-2.5 px-3 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                  tab === 'online'
                    ? 'bg-white text-slate-900 shadow'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="w-4 h-4" />
                ออนไลน์ (Room)
              </button>
              <button
                type="button"
                onClick={() => setTab('gallery')}
                className={`py-2.5 px-3 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                  tab === 'gallery'
                    ? 'bg-white text-slate-900 shadow'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                คลังการ์ด (32 ใบ)
              </button>
            </div>
          </div>
        </motion.div>

        {/* TAB 1: LOCAL / PLAYTEST SETUP */}
        {tab === 'local' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl shadow-md border border-slate-200 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  🎮 ตั้งค่าห้องเล่นออฟไลน์ / Playtest (1–4 ผู้เล่น)
                </h2>
                <p className="text-xs text-slate-500">
                  ผสมคนและ AI Bot ได้อิสระ • เป้าหมายคะแนนอัตโนมัติ:{' '}
                  <strong>
                    {players.length <= 2
                      ? '16 PT'
                      : players.length === 3
                        ? '14 PT'
                        : '12 PT'}
                  </strong>
                </p>
              </div>
              {players.length < 4 && (
                <button
                  type="button"
                  onClick={addPlayer}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-display font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <Plus className="w-4 h-4" /> เพิ่มผู้เล่น ({players.length}/4)
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {players.map((p, idx) => {
                const col = PLAYER_COLORS[idx % PLAYER_COLORS.length];
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border-2 ${col.border} ${col.light} p-3.5 flex items-center gap-3`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl ${col.bg} text-white font-display font-bold flex items-center justify-center shrink-0 shadow-sm`}
                    >
                      P{idx + 1}
                    </div>
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) =>
                        setPlayers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPlayers((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, isBot: !item.isBot }
                              : item
                          )
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 border transition shrink-0 ${
                        p.isBot
                          ? 'bg-violet-600 text-white border-violet-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {p.isBot ? (
                        <>
                          <Bot className="w-3.5 h-3.5" /> AI Bot
                        </>
                      ) : (
                        <>
                          <User className="w-3.5 h-3.5" /> คนเล่น
                        </>
                      )}
                    </button>
                    {players.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePlayer(idx)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => onStartLocal(players)}
                className="px-7 py-3 rounded-2xl bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 text-white font-display font-bold text-base shadow-lg hover:shadow-xl active:scale-[0.98] transition flex items-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                เริ่มเกมเลย! (เข้าสู่ Setup & Snake Draft)
              </button>
            </div>
          </motion.div>
        )}

        {/* TAB 2: ONLINE MULTIPLAYER */}
        {tab === 'online' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl shadow-md border border-slate-200 p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                🌐 เล่นออนไลน์แบบ Real-Time (Room Code 6 หลัก)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                ซิงค์สถานะเกมแบบ Real-Time ผ่าน Socket.io Server (เล่นข้ามมือถือ/คอมพิวเตอร์บน Wi-Fi เดียวกันหรือ Deploy ขึ้นออนไลน์ได้ทันที และรองรับ Firebase Firestore ด้วย)
              </p>
            </div>

            <div className="max-w-md space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                ชื่อของคุณในห้อง:
              </label>
              <input
                type="text"
                value={onlineName}
                onChange={(e) => setOnlineName(e.target.value)}
                placeholder="เช่น คุณสมชาย"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>

            {onlineError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                ⚠️ {onlineError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-sky-900">
                  สร้างห้องใหม่ (เป็น Host)
                </h3>
                <p className="text-xs text-slate-600">
                  สร้างรหัสห้อง 6 หลัก แชร์ให้เพื่อน 2–4 คน หรือเติม AI Bot และคุมสิทธิ์เปลี่ยนผู้เล่นที่หลุดเป็น AI ได้
                </p>
                <button
                  type="button"
                  disabled={loadingOnline}
                  onClick={handleCreateOnline}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-display font-bold text-sm shadow transition"
                >
                  {loadingOnline ? 'กำลังสร้างห้อง...' : 'สร้างห้องออนไลน์ใหม่'}
                </button>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-emerald-900">
                  เข้าร่วมห้องด้วยรหัส 6 หลัก
                </h3>
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="กรอกรหัส เช่น A7K9P2"
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-center font-mono text-lg font-bold tracking-[0.25em] uppercase focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <button
                  type="button"
                  disabled={loadingOnline}
                  onClick={handleJoinOnline}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm shadow transition"
                >
                  {loadingOnline ? 'กำลังเข้าร่วม...' : 'เข้าร่วมห้อง'}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 3: FULL 32-CARD GALLERY */}
        {tab === 'gallery' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl shadow-md border border-slate-200 p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  🃏 คลังการ์ดสองหน้าทั้ง 32 ใบ (64 หน้าอาร์ตพร้อมปริ้นท์)
                </h2>
                <p className="text-xs text-slate-500">
                  คลิกไอคอนแว่นตาหรือคลิกขวาที่การ์ดเพื่อซูมดูรายละเอียดและพลิก 3D หน้าแดง ↔ หลังเขียว
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([0, 1, 2, 3] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setGalleryStar(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      galleryStar === s
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {s === 0 ? 'ทั้งหมด (32)' : '★'.repeat(s)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setGalleryFace((f) => (f === 'front' ? 'back' : 'front'))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    galleryFace === 'front'
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  กำลังแสดง: {galleryFace === 'front' ? 'หน้าแดง (ปัญหา)' : 'หลังเขียว (แก้แล้ว)'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 justify-center sm:justify-start">
              {filteredCards.map((c) => (
                <GameCard
                  key={c.id}
                  cardId={c.id}
                  face={galleryFace}
                  compact
                  onInspect={onInspectCard}
                />
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};
