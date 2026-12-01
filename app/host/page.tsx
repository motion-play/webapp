
'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';

import { gameClient, SERVER_URL } from '@/lib/client';
import GameStage from '@/components/GameStage';

type GameState = {
  status: 'waiting' | 'playing' | 'finished';
  players: number;
  score: number;
  remaining: number;
};

export default function HostPage() {
  const [roomId, setRoomId] = useState('');
  const [hostRoom, setHostRoom] = useState<any>(null);
  const [controllerUrl, setControllerUrl] = useState('');
  const [gameState, setGameState] = useState<GameState>({
    status: 'waiting',
    players: 1,
    score: 0,
    remaining: 60
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');

    try {
      const room = await gameClient().create('catch-the-word');

      setHostRoom(room);
      setRoomId(room.roomId);

      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        window.location.origin;

      const url = new URL('/controller', appUrl);
      url.searchParams.set('roomId', room.roomId);

      setControllerUrl(url.toString());

      // Listen for server-authoritative game state.
      room.onMessage('game-state', (state: GameState) => {
        setGameState(state);
      });

      room.onMessage('start-error', (message: { message: string }) => {
        setError(message.message);
      });

      room.onMessage('game-over', () => {
        setGameState((previous) => ({
          ...previous,
          status: 'finished',
          remaining: 0
        }));
      });

    } catch (e) {
      console.error('Room creation failed:', e);

      setError(
        e instanceof Error
          ? e.message
          : 'Could not connect to game server'
      );
    } finally {
      setBusy(false);
    }
  }

  function startGame() {
    if (!hostRoom || gameState.players < 2) return;

    setError('');
    hostRoom.send('start');
  }

  function playAgain() {
    if (!hostRoom) return;

    setError('');
    hostRoom.send('restart');
  }

  useEffect(() => {
    return () => {
      hostRoom?.leave();
    };
  }, [hostRoom]);

  const isWaiting = gameState.status === 'waiting';
  const isPlaying = gameState.status === 'playing';
  const isFinished = gameState.status === 'finished';

  return (
    <main className="shell">

      <header className="topbar">
        <Link className="brand" href="/">
          Motion<span>Play</span>
        </Link>

        <span className="pill">HOST SCREEN</span>
      </header>

      <section className="center">

        <h1>Catch the Word 🍓</h1>

        <p className="muted">
          Create a room, connect your phone and start playing.
        </p>

        {!hostRoom && (
          <button
            className="btn"
            onClick={create}
            disabled={busy}
          >
            {busy ? 'Creating room…' : 'Create game'}
          </button>
        )}

        {error && (
          <p style={{ color: '#c33', marginTop: 12 }}>
            {error}
          </p>
        )}

        {hostRoom && (
          <>
            <div
              className="panel"
              style={{
                marginTop: 22,
                padding: 22,
                display: 'flex',
                gap: 28,
                alignItems: 'center',
                justifyContent: 'center',
                flexWrap: 'wrap'
              }}
            >

              {isWaiting && (
                <div className="qr">
                  <QRCodeSVG
                    value={controllerUrl}
                    size={180}
                    level="H"
                  />
                </div>
              )}

              <div style={{ textAlign: 'left' }}>
                <h2>
                  {isWaiting && 'Waiting for players'}
                  {isPlaying && 'Game in progress'}
                  {isFinished && 'Round complete!'}
                </h2>

                <p className="muted">
                  Room: {roomId}
                </p>

                <p className="status">
                  📱 Connected players: {gameState.players}
                </p>

                {isWaiting && (
                  <p className="muted">
                    Scan the QR code with your phone to connect.
                  </p>
                )}

                {isPlaying && (
                  <p className="muted">
                    The game is now running.
                  </p>
                )}

                {isFinished && (
                  <p className="muted">
                    Final score: {gameState.score}
                  </p>
                )}

                {isWaiting && (
                  <p style={{ wordBreak: 'break-all' }}>
                    {controllerUrl}
                  </p>
                )}

                <small className="muted">
                  Game server: {SERVER_URL}
                </small>
              </div>
            </div>

            {isWaiting && (
              <div style={{ marginTop: 22 }}>
                <button
                  className="btn"
                  onClick={startGame}
                  disabled={gameState.players < 2}
                >
                  {gameState.players < 2
                    ? 'Waiting for phone connection…'
                    : 'Start Game'}
                </button>
              </div>
            )}

            {isFinished && (
              <div style={{ marginTop: 22 }}>
                <button
                  className="btn"
                  onClick={playAgain}
                >
                  Play Again
                </button>
              </div>
            )}
          </>
        )}

      </section>

      {hostRoom && (
        <GameStage room={hostRoom} />
      )}

    </main>
  );
}
