
'use client';

import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';

import { gameClient, SERVER_URL } from '@/lib/client';
import GameStage from '@/components/GameStage';

export default function HostPage() {
  const [roomId, setRoomId] = useState('');
  const [controllerUrl, setControllerUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');
    setRoomId('');
    setControllerUrl('');

    try {
      const room = await gameClient().create('catch-the-word');

      const newRoomId = room.roomId;

      setRoomId(newRoomId);

      // Use the configured public/LAN URL when supplied.
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        window.location.origin;

      const url = new URL('/controller', appUrl);
      url.searchParams.set('roomId', newRoomId);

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

              <p className="muted">
                Game server: {SERVER_URL}
              </p>
            </div>
          </div>
        )}
      </section>

      {roomId && <GameStage roomId={roomId} />}
    </main>
  );
}
