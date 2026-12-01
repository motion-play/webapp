
'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

import * as poseDetection from '@tensorflow-models/pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import * as tf from '@tensorflow/tfjs-core';

import { gameClient } from '@/lib/client';

type GameState = {
  status: 'waiting' | 'playing' | 'finished';
  players: number;
  target: string;
  score: number;
  remaining: number;
};

function Controller() {
  const params = useSearchParams();
  const roomId = params.get('roomId') || '';

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [status, setStatus] = useState('Connect to a game room');
  const [x, setX] = useState(0.5);
  const [gameStatus, setGameStatus] = useState<
    'waiting' | 'playing' | 'finished'
  >('waiting');

  const [connected, setConnected] = useState(false);
  const [tracking, setTracking] = useState(false);

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | undefined;
    let detector: poseDetection.PoseDetector | undefined;
    let room: any;
    let raf = 0;
    let lastSend = 0;
    let latestGameStatus: GameState['status'] = 'waiting';
    let trackingReady = false;

    async function start() {
      if (!roomId) {
        setStatus('Open the controller using the QR code on the host screen.');
        return;
      }

      try {
        // 1. Connect to the game room.
        setStatus('Connecting to game...');

        room = await gameClient().joinById(roomId);

        if (stop) {
          room.leave();
          return;
        }

        setConnected(true);

        // 2. Listen for server game state.
        room.onMessage('game-state', (state: GameState) => {
          latestGameStatus = state.status;
          setGameStatus(state.status);

          if (!trackingReady) return;

          if (state.status === 'waiting') {
            setStatus('Connected! Waiting for the host to start...');
          } else if (state.status === 'playing') {
            setStatus('Game started! Move your hands!');
          } else {
            setStatus('Game finished! Waiting for the host...');
          }
        });

        room.onMessage('game-started', () => {
          setStatus('Game started! Move your hands!');
        });

        room.onMessage('game-over', () => {
          setStatus('Game finished! Waiting for the host...');
        });

        // 3. Load TensorFlow and MoveNet.
        setStatus('Loading movement tracker...');

        await tf.setBackend('webgl');
        await tf.ready();

        detector = await poseDetection.createDetector(
          poseDetection.SupportedModels.MoveNet,
          {
            modelType:
              poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING
          }
        );

        if (stop) return;

        // 4. Request camera access.
        setStatus('Starting camera...');

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: 640,
            height: 480
          },
          audio: false
        });

        if (stop || !videoRef.current) return;

        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        if (stop) return;

        trackingReady = true;
        setTracking(true);

        if (latestGameStatus === 'waiting') {
          setStatus('Connected! Waiting for the host to start...');
        } else if (latestGameStatus === 'playing') {
          setStatus('Game started! Move your hands!');
        } else {
          setStatus('Game finished! Waiting for the host...');
        }

        // 5. Track wrists and send movement only during gameplay.
        const loop = async () => {
          if (stop || !videoRef.current || !detector) return;

          const now = performance.now();

          if (videoRef.current.readyState >= 2) {
            const poses = await detector.estimatePoses(
              videoRef.current
            );

            if (stop) return;

            const keypoints = poses[0]?.keypoints || [];

            const left = keypoints.find(
              (k) =>
                k.name === 'left_wrist' &&
                (k.score || 0) > 0.25
            );

            const right = keypoints.find(
              (k) =>
                k.name === 'right_wrist' &&
                (k.score || 0) > 0.25
            );

            const wrists = [left, right].filter(
              Boolean
            ) as poseDetection.Keypoint[];

            if (wrists.length > 0) {
              const raw =
                wrists.reduce((sum, k) => sum + k.x, 0) /
                wrists.length /
                videoRef.current.videoWidth;

              const normalized = Math.max(
                0,
                Math.min(1, 1 - raw)
              );

              setX(normalized);

              // Only send movement when the server says the game is playing.
              if (
                latestGameStatus === 'playing' &&
                now - lastSend > 55
              ) {
                room.send('move', {
                  x: normalized
                });

                lastSend = now;
              }

              // Draw wrist detection points on the camera preview.
              const canvas = canvasRef.current;
              const ctx = canvas?.getContext('2d');

              if (ctx && canvas && videoRef.current) {
                canvas.width = videoRef.current.videoWidth;
                canvas.height = videoRef.current.videoHeight;

                ctx.clearRect(
                  0,
                  0,
                  canvas.width,
                  canvas.height
                );

                wrists.forEach((keypoint) => {
                  ctx.beginPath();
                  ctx.arc(
                    keypoint.x,
                    keypoint.y,
                    12,
                    0,
                    Math.PI * 2
                  );

                  ctx.fillStyle = '#ffdf4d';
                  ctx.fill();
                });
              }
            }
          }

          if (!stop) {
            raf = requestAnimationFrame(loop);
          }
        };

        loop();

      } catch (e) {
        console.error('Controller error:', e);

        setStatus(
          e instanceof Error
            ? e.message
            : 'Could not start camera/controller'
        );
      }
    }

    start();

    return () => {
      stop = true;

      cancelAnimationFrame(raf);

      stream?.getTracks().forEach((track) => {
        track.stop();
      });

      detector?.dispose();
      room?.leave();
    };
  }, [roomId]);

  return (
    <main className="shell">

      <header className="topbar">
        <Link href="/" className="brand">
          Motion<span>Play</span>
        </Link>

        <span className="pill">PHONE CONTROLLER</span>
      </header>

      <section className="center">

        <h1>Move your hands 👋</h1>

        <p className="muted">
          Keep both wrists visible. Move left and right
          to guide the basket on the big screen.
        </p>

        <div className="camera">
          <video
            ref={videoRef}
            playsInline
            muted
          />

          <canvas ref={canvasRef} />
        </div>

        <div className="panel" style={{ marginTop: 16 }}>

          <p className="status">
            {connected ? '🟢 Connected to game' : '🟡 Connecting...'}
          </p>

          <p className="status">
            {tracking ? '🟢 Movement tracking ready' : '🟡 Preparing camera...'}
          </p>

          <p className="status">
            {gameStatus === 'waiting' && '⏳ Waiting for host to start'}
            {gameStatus === 'playing' && '🎮 Game in progress'}
            {gameStatus === 'finished' && '🏁 Game finished'}
          </p>

          <p className="muted">
            {status}
          </p>

        </div>

        <div className="panel" style={{ marginTop: 16 }}>

          <div
            className="row"
            style={{ justifyContent: 'space-between' }}
          >
            <strong>Controller position</strong>
            <strong>{Math.round(x * 100)}%</strong>
          </div>

          <div
            style={{
              height: 12,
              background: '#e5e7eb',
              borderRadius: 20,
              marginTop: 12,
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${x * 100}%`,
                background: '#7057e8',
                borderRadius: 20,
                transition: 'width 80ms linear'
              }}
            />
          </div>

          <p className="muted">
            Camera frames stay on this phone.
            Only the position value is sent to the game server.
          </p>

        </div>

      </section>
    </main>
  );
}

export default function ControllerPage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          Loading controller...
        </main>
      }
    >
      <Controller />
    </Suspense>
  );
}
