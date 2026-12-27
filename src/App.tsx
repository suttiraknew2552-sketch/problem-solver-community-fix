import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CardInspectorModal } from './components/CardInspectorModal';
import { EndgameModal } from './components/EndgameModal';
import { GameBoard } from './components/GameBoard';
import { HomeScreen } from './components/HomeScreen';
import { OnlineLobby } from './components/OnlineLobby';
import { SetupScreen } from './components/SetupScreen';
import { runBotStep } from './engine/bot';
import {
  beginEndPhase,
  centralExchange,
  createGameState,
  farmResource,
  pickRefillCard,
  setupDraftCard,
  setupPickResource,
  solveProblemCard,
  submitEndPhaseDiscard,
  swapProblemCard,
  tapGreenCard,
  toggleIgnoreDebuff,
  tuckResource,
  untuckResource,
  upgradeSkill,
  useEconLv1,
  useEconLv2,
} from './engine/rules';
import {
  AdvancedResourceKey,
  BasicResourceKey,
  GameState,
  PlayerConfig,
  ResourceKey,
  SkillKey,
  StarLevel,
  TapCardOptions,
} from './engine/types';
import {
  addBotToOnlineRoom,
  convertPlayerToBotOnline,
  createOnlineRoom,
  generatePlayerId,
  joinOnlineRoom,
  OnlineRoomDoc,
  pushOnlineGameState,
  removeMemberFromOnlineRoom,
  startOnlineRoomGame,
  subscribeToOnlineRoom,
} from './services/multiplayer';
import { sfx } from './services/sfx';
import {
  clearLocalGame,
  clearOnlineSession,
  loadLocalGame,
  loadOnlineSession,
  OnlineSession,
  saveLocalGame,
  saveOnlineSession,
} from './services/storage';

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [savedLocalGame, setSavedLocalGame] = useState<GameState | null>(() =>
    loadLocalGame()
  );
  const [savedOnlineSession, setSavedOnlineSession] =
    useState<OnlineSession | null>(() => loadOnlineSession());

  // Online multiplayer state
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomDoc | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);

  // UI polish states
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [flippingCardId, setFlippingCardId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [turnBanner, setTurnBanner] = useState<{
    playerName: string;
    turnNumber: number;
    ap: number;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const turnBannerTimerRef = useRef<number | null>(null);

  // Card Inspector modal
  const [inspectCard, setInspectCard] = useState<{
    id: number;
    face: 'front' | 'back';
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Commit state helper (auto-saves local OR syncs online room)
  const commitState = useCallback(
    (next: GameState) => {
      setGameState(next);
      if (next.mode === 'local') {
        saveLocalGame(next);
        setSavedLocalGame(next);
      } else if (next.mode === 'online' && next.roomCode) {
        pushOnlineGameState(next.roomCode, next).catch((err) => {
          showToast(`ซิงค์ออนไลน์ไม่สำเร็จ: ${(err as Error).message}`);
        });
      }
      if (next.status === 'ended') {
        sfx.victory();
      }
    },
    [showToast]
  );

  const runAction = useCallback(
    (fn: (s: GameState) => GameState, sound: 'click' | 'token' | 'upgrade' | 'flip' = 'click') => {
      if (!gameState) return;
      try {
        const next = fn(gameState);
        if (sound === 'token') sfx.token();
        else if (sound === 'upgrade') sfx.upgrade();
        else if (sound === 'flip') sfx.cardFlip();
        else sfx.click();
        commitState(next);
      } catch (err) {
        sfx.error();
        showToast(`⚠️ ${(err as Error).message}`);
      }
    },
    [gameState, commitState, showToast]
  );

  // Subscribe to Online Room changes
  useEffect(() => {
    if (!onlineRoom?.roomCode) return;
    const unsub = subscribeToOnlineRoom(
      onlineRoom.roomCode,
      (updated) => {
        if (!updated) return;
        setOnlineRoom(updated);
        if (updated.status === 'started' && updated.gameState) {
          setGameState(updated.gameState);
        }
      },
      myPlayerId
    );
    return unsub;
  }, [onlineRoom?.roomCode, myPlayerId]);

  // Turn-Start Notification (Point #8): Prominent Banner + SFX + Browser Tab Title
  const prevTurnKeyRef = useRef<string>('');
  useEffect(() => {
    if (!gameState || gameState.status !== 'playing') {
      document.title = 'Problem Solver: Community Fix! — Digital Board Game (v1.0)';
      return;
    }
    const cur = gameState.players[gameState.currentPlayerIdx];
    const isMyTurn =
      !cur.isBot && (gameState.mode === 'local' || cur.id === myPlayerId);

    document.title = isMyTurn
      ? `🔔 ถึงเทิร์นของคุณ! (${cur.name}) | Community Fix!`
      : `รอเทิร์น ${cur.name} | Community Fix!`;

    const key = `${gameState.turnNumber}-${gameState.currentPlayerIdx}`;
    if (prevTurnKeyRef.current !== key) {
      prevTurnKeyRef.current = key;
      if (isMyTurn) {
        sfx.turnNotify();
        setTurnBanner({
          playerName: cur.name,
          turnNumber: gameState.turnNumber,
          ap: gameState.turn.ap,
        });
        if (turnBannerTimerRef.current) {
          window.clearTimeout(turnBannerTimerRef.current);
        }
        turnBannerTimerRef.current = window.setTimeout(() => {
          setTurnBanner(null);
        }, 3200);
      }
    }
  }, [gameState, myPlayerId]);

  // Smart AI Bot automatic step loop (in Online mode, only Host executes bot steps!)
  useEffect(() => {
    if (
      !gameState ||
      (gameState.status !== 'setup' && gameState.status !== 'playing') ||
      flippingCardId !== null
    ) {
      return;
    }

    const active = gameState.players[gameState.currentPlayerIdx];
    if (!active?.isBot) return;

    if (gameState.mode === 'online' && onlineRoom?.hostId !== myPlayerId) {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        const next = runBotStep(gameState);
        if (next !== gameState) {
          commitState(next);
        }
      } catch (err) {
        showToast(`Bot error: ${(err as Error).message}`);
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [gameState, flippingCardId, onlineRoom?.hostId, myPlayerId, commitState, showToast]);

  // Animated 3D Card Flip when solving a Problem Card!
  const handleSolveWithFlip = useCallback(
    (cardId: number, healthLv3Refund?: 'water' | 'human') => {
      if (!gameState || flippingCardId !== null) return;
      try {
        // Validate eagerly so invalid solves fail immediately
        const next = solveProblemCard(gameState, cardId, { healthLv3Refund });
        sfx.cardFlip();
        setFlippingCardId(cardId);
        window.setTimeout(() => {
          setFlippingCardId(null);
          commitState(next);
          showToast(`✨ แก้ปัญหา #${cardId} สำเร็จ! พลิกเป็นโครงสร้างพื้นฐานสีเขียว`);
        }, 720);
      } catch (err) {
        sfx.error();
        showToast(`⚠️ ${(err as Error).message}`);
      }
    },
    [gameState, flippingCardId, commitState, showToast]
  );

  // Handlers for Home / Online Lobby
  const handleStartLocal = (players: PlayerConfig[]) => {
    sfx.click();
    const state = createGameState(players, { mode: 'local' });
    setOnlineRoom(null);
    setMyPlayerId(null);
    commitState(state);
  };

  const handleResumeLocal = () => {
    if (!savedLocalGame) return;
    sfx.click();
    setOnlineRoom(null);
    setMyPlayerId(null);
    setGameState(savedLocalGame);
  };

  const handleCreateOnline = async (hostName: string) => {
    const pid = generatePlayerId();
    const room = await createOnlineRoom(pid, hostName);
    setMyPlayerId(pid);
    setOnlineRoom(room);
    const session: OnlineSession = {
      roomCode: room.roomCode,
      playerId: pid,
      playerName: hostName.trim() || 'Host',
    };
    saveOnlineSession(session);
    setSavedOnlineSession(session);
    sfx.upgrade();
  };

  const handleJoinOnline = async (roomCode: string, playerName: string) => {
    const pid = generatePlayerId();
    const room = await joinOnlineRoom(roomCode, pid, playerName);
    setMyPlayerId(pid);
    setOnlineRoom(room);
    const session: OnlineSession = {
      roomCode: room.roomCode,
      playerId: pid,
      playerName: playerName.trim() || 'ผู้เล่น',
    };
    saveOnlineSession(session);
    setSavedOnlineSession(session);
    if (room.status === 'started' && room.gameState) {
      setGameState(room.gameState);
    }
    sfx.upgrade();
  };

  const handleReconnectOnline = async () => {
    if (!savedOnlineSession) return;
    try {
      const room = await joinOnlineRoom(
        savedOnlineSession.roomCode,
        savedOnlineSession.playerId,
        savedOnlineSession.playerName
      );
      setMyPlayerId(savedOnlineSession.playerId);
      setOnlineRoom(room);
      if (room.status === 'started' && room.gameState) {
        setGameState(room.gameState);
      }
      sfx.turnNotify();
    } catch (err) {
      clearOnlineSession();
      setSavedOnlineSession(null);
      showToast(`ไม่สามารถเชื่อมต่อห้องเดิมได้: ${(err as Error).message}`);
    }
  };

  const handleExitHome = () => {
    setGameState(null);
    setOnlineRoom(null);
    setSavedLocalGame(loadLocalGame());
  };

  const handlePlayAgain = () => {
    if (!gameState) return;
    clearLocalGame();
    const configs: PlayerConfig[] = gameState.players.map((p) => ({
      id: p.id,
      name: p.name.replace(/ \(AI\)$/, ''),
      isBot: p.isBot,
      colorIdx: p.colorIdx,
    }));
    const fresh = createGameState(configs, {
      mode: gameState.mode,
      roomCode: gameState.roomCode,
    });
    commitState(fresh);
  };

  const isHost =
    gameState?.mode === 'online'
      ? onlineRoom?.hostId === myPlayerId
      : true;

  // ==================== RENDER ROUTER ====================
  let content: React.ReactNode;

  if (!gameState && onlineRoom && onlineRoom.status === 'lobby' && myPlayerId) {
    content = (
      <OnlineLobby
        room={onlineRoom}
        myPlayerId={myPlayerId}
        onAddBot={() => addBotToOnlineRoom(onlineRoom)}
        onRemoveMember={(id) => removeMemberFromOnlineRoom(onlineRoom, id)}
        onStartGame={() => startOnlineRoomGame(onlineRoom)}
        onLeave={() => {
          setOnlineRoom(null);
          clearOnlineSession();
          setSavedOnlineSession(null);
        }}
      />
    );
  } else if (!gameState) {
    content = (
      <HomeScreen
        savedLocalGame={savedLocalGame}
        savedOnlineSession={savedOnlineSession}
        onStartLocal={handleStartLocal}
        onResumeLocal={handleResumeLocal}
        onCreateOnline={handleCreateOnline}
        onJoinOnline={handleJoinOnline}
        onReconnectOnline={handleReconnectOnline}
        onInspectCard={(id, face) => setInspectCard({ id, face })}
      />
    );
  } else if (gameState.status === 'setup') {
    const active = gameState.players[gameState.currentPlayerIdx];
    const canActSetup =
      !active.isBot &&
      (gameState.mode === 'local' || active.id === myPlayerId);
    content = (
      <SetupScreen
        state={gameState}
        canAct={canActSetup}
        onPickResource={(res) =>
          runAction((s) => setupPickResource(s, res), 'token')
        }
        onDraftCard={(cid) =>
          runAction((s) => setupDraftCard(s, cid), 'click')
        }
        onInspectCard={(id, face) => setInspectCard({ id, face })}
        onExitHome={handleExitHome}
      />
    );
  } else if (gameState.status === 'ended') {
    content = (
      <EndgameModal
        state={gameState}
        onPlayAgain={handlePlayAgain}
        onReturnHome={handleExitHome}
      />
    );
  } else {
    content = (
      <GameBoard
        state={gameState}
        myPlayerId={myPlayerId}
        isHost={isHost}
        muted={muted}
        flippingCardId={flippingCardId}
        toastMessage={toast}
        onToggleMute={() => setMuted(sfx.toggleMute())}
        onFarm={(res: BasicResourceKey) =>
          runAction((s) => farmResource(s, res), 'token')
        }
        onSolve={handleSolveWithFlip}
        onSwapProblem={(redId, mStar, mCardId) =>
          runAction((s) => swapProblemCard(s, redId, mStar, mCardId), 'click')
        }
        onTapGreen={(cid: number, opts?: TapCardOptions) =>
          runAction((s) => tapGreenCard(s, cid, opts), 'token')
        }
        onCentralExchange={(payBasic, targetAdv: AdvancedResourceKey) =>
          runAction((s) => centralExchange(s, payBasic, targetAdv), 'token')
        }
        onUpgradeSkill={(skill: SkillKey) =>
          runAction((s) => upgradeSkill(s, skill), 'upgrade')
        }
        onUseEconLv1={(give, get) =>
          runAction((s) => useEconLv1(s, give, get), 'token')
        }
        onUseEconLv2={(payBasic, targetAdv) =>
          runAction((s) => useEconLv2(s, payBasic, targetAdv), 'token')
        }
        onToggleIgnore={(cid) =>
          runAction((s) => toggleIgnoreDebuff(s, cid), 'click')
        }
        onTuck={(cid, res: ResourceKey) =>
          runAction((s) => tuckResource(s, cid, res), 'token')
        }
        onUntuck={(cid, res: ResourceKey) =>
          runAction((s) => untuckResource(s, cid, res), 'click')
        }
        onEndTurn={() => runAction((s) => beginEndPhase(s), 'click')}
        onSubmitDiscard={(discards) =>
          runAction((s) => submitEndPhaseDiscard(s, discards), 'click')
        }
        onPickRefill={(star: StarLevel, cid: number) =>
          runAction((s) => pickRefillCard(s, star, cid), 'click')
        }
        onConvertToBot={
          gameState.mode === 'online' && isHost
            ? (pid) => {
                convertPlayerToBotOnline(gameState.roomCode, gameState, pid)
                  .then((next) => {
                    setGameState(next);
                    showToast('🤖 เปลี่ยนผู้เล่นเป็น AI Bot สำเร็จ');
                  })
                  .catch((err) => showToast((err as Error).message));
              }
            : undefined
        }
        onInspectCard={(id, face) => setInspectCard({ id, face })}
        onExitHome={handleExitHome}
      />
    );
  }

  return (
    <>
      {content}
      {turnBanner && (
        <div
          onClick={() => setTurnBanner(null)}
          className="fixed inset-x-0 top-16 z-50 flex justify-center px-4 pointer-events-none"
        >
          <div className="pointer-events-auto cursor-pointer px-6 py-3.5 rounded-2xl bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 text-white shadow-2xl border-2 border-white/40 flex items-center gap-3 animate-bounce">
            <span className="text-2xl">🔔</span>
            <div>
              <div className="font-display font-extrabold text-base sm:text-lg leading-tight">
                ถึงเทิร์นของคุณแล้ว! — {turnBanner.playerName}
              </div>
              <div className="text-xs text-sky-100 font-semibold">
                รอบที่ {turnBanner.turnNumber} • คุณมี {turnBanner.ap} AP พร้อมใช้งาน (คลิกเพื่อปิด)
              </div>
            </div>
          </div>
        </div>
      )}
      <CardInspectorModal
        cardId={inspectCard?.id ?? null}
        initialFace={inspectCard?.face ?? 'front'}
        player={
          gameState
            ? gameState.players[gameState.currentPlayerIdx]
            : undefined
        }
        onClose={() => setInspectCard(null)}
      />
    </>
  );
}
