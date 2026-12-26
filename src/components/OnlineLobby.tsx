import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Trash2,
  User,
  Wifi,
} from 'lucide-react';
import {
  isFirebaseConfigured,
  OnlineRoomDoc,
} from '../services/multiplayer';
import { PLAYER_COLORS } from './SkillTreeBoard';

interface OnlineLobbyProps {
  room: OnlineRoomDoc;
  myPlayerId: string;
  onAddBot: () => void;
  onRemoveMember: (memberId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  room,
  myPlayerId,
  onAddBot,
  onRemoveMember,
  onStartGame,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const isHost = room.hostId === myPlayerId;

  const copyCode = () => {
    navigator.clipboard?.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="min-h-screen tabletop-bg flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold mb-2">
              <Wifi className="w-3.5 h-3.5" />
              {isFirebaseConfigured
                ? 'Firebase Realtime Sync'
                : 'Socket.io Real-Time Multiplayer Server'}
            </span>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              ห้องรอเริ่มเกมออนไลน์
            </h2>
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> ออกจากห้อง
          </button>
        </div>

        {/* Room Code Box */}
        <div className="rounded-2xl bg-slate-900 text-white p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400">รหัสห้อง 6 หลัก (ส่งให้เพื่อน)</div>
            <div className="font-mono text-3xl font-extrabold tracking-[0.28em] mt-0.5 text-sky-300">
              {room.roomCode}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" /> คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" /> คัดลอกรหัส
                </>
              )}
            </button>
            <button
              type="button"
              onClick={copyInviteLink}
              className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4" /> คัดลอกลิงก์แล้ว
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" /> คัดลอกลิงก์เชิญ
                </>
              )}
            </button>
          </div>
        </div>

        {/* Member List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">
              รายชื่อผู้เล่น ({room.members.length}/4 คน)
            </span>
            {isHost && room.members.length < 4 && (
              <button
                type="button"
                onClick={onAddBot}
                className="px-3 py-1 rounded-xl bg-violet-100 hover:bg-violet-200 text-violet-800 text-xs font-bold flex items-center gap-1"
              >
                <Bot className="w-3.5 h-3.5" /> + เพิ่ม AI Bot
              </button>
            )}
          </div>

          <div className="space-y-2">
            {room.members.map((m, idx) => {
              const col = PLAYER_COLORS[idx % PLAYER_COLORS.length];
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl ${col.bg} text-white font-display font-bold flex items-center justify-center`}
                    >
                      {m.isBot ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                        {m.name}
                        {m.id === room.hostId && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <Crown className="w-3 h-3" /> Host
                          </span>
                        )}
                        {m.id === myPlayerId && (
                          <span className="text-[10px] text-sky-600 font-bold">
                            (คุณ)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            m.isBot
                              ? 'bg-violet-500'
                              : m.connected
                                ? 'bg-emerald-500'
                                : 'bg-slate-400'
                          }`}
                        />
                        {m.isBot
                          ? 'AI Bot อัจฉริยะ'
                          : m.connected
                            ? 'ออนไลน์ (เชื่อมต่อแล้ว)'
                            : 'หลุดการเชื่อมต่อ'}
                      </div>
                    </div>
                  </div>
                  {isHost && m.id !== room.hostId && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.id)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Start Button */}
        {isHost ? (
          <button
            type="button"
            disabled={room.members.length < 1}
            onClick={onStartGame}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 text-white font-display font-bold text-base shadow-lg flex items-center justify-center gap-2 transition"
          >
            <Play className="w-5 h-5 fill-current" />
            เริ่มเกมออนไลน์ ({room.members.length} ผู้เล่น)
          </button>
        ) : (
          <div className="text-center py-3 rounded-2xl bg-slate-100 text-slate-600 text-sm font-semibold">
            ⏳ กำลังรอ Host กดเริ่มเกม...
          </div>
        )}
      </div>
    </div>
  );
};
