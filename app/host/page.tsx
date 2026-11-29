
'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';

import { gameClient, SERVER_URL } from '@/lib/client';
import GameStage from '@/components/GameStage';

export default function HostPage() {
  const [roomId, setRoomId] = useState('');
  const [hostRoom, setHostRoom] = useState<any>(null);
  const [controllerUrl, setControllerUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Create a room. Colyseus create() also joins the host.
  async function create() {
    setBusy(true);
    setError('');

    try {
      const room = await gameClient().create('catch-the-word');

      setHostRoom(room);
      setRoomId(room.roomId);

      // Build the phone controller URL.
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        window.location.origin;

      const url = new URL('/controller', appUrl);
      url.searchParams.set('roomId', room.roomId);

      setControllerUrl(url.toString());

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

  // The host owns the room connection.
  // Leave it when the host page unmounts or changes rooms.
  useEffect(() => {
    return () => {
      hostRoom?.leave();
    };
  }, [hostRoom]);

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
          Create a room, scan the QR code with your phone,
          then play on this screen.
        </p>

        <div className="row">
          <button
            className="btn"
            onClick={create}
            disabled={busy}
          >
            {busy ? 'Creating…' : 'Create game'}
          </button>

          {roomId && (
            <span className="status">
              Room: {roomId}
            </span>
          )}
        </div>

        {error && (
          <p style={{ color: '#c33' }}>
            {error}
          </p>
        )}

        {controllerUrl && (
          <div
            className="panel"
            style={{
              marginTop: 22,
              display: 'flex',
              gap: 28,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div className="qr">
              <QRCodeSVG
                value={controllerUrl}
                size={180}
                level="H"
              />
            </div>

            <div>
              <h2>Connect your phone</h2>

              <p className="muted">
                Scan this QR code to open the movement controller.
              </p>

              <p style={{ wordBreak: 'break-all' }}>
                {controllerUrl}
              </p>

              <small className="muted">
                Game server: {SERVER_URL}
              </small>
            </div>
          </div>
        )}

      </section>

      {/* Reuse the host's existing room connection */}
      {hostRoom && (
        <GameStage room={hostRoom} />
      )}

    </main>
  );
}
