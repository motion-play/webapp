
'use client';

import { useEffect, useRef, useState } from 'react';
import { gameClient } from '@/lib/client';

type Word = {
  id: string;
  word: string;
  emoji: string;
  x: number;
  y: number;
};

type Snapshot = {
  target: string;
  score: number;
  words: Word[];
  catcherX: number;
  remaining: number;
};

export default function GameStage({ roomId }: { roomId: string }) {
  const host = useRef<HTMLDivElement>(null);

  const [score, setScore] = useState(0);
  const [target, setTarget] = useState('APPLE');
  const [remaining, setRemaining] = useState(60);
  const [connected, setConnected] = useState(false);

  // Speak the current target word.
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      const utterance = new SpeechSynthesisUtterance(
        target.toLowerCase()
      );

      utterance.lang = 'en-GB';

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }

    return () => {
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        window.speechSynthesis.cancel();
      }
    };
  }, [target]);

  // Connect to the game server and initialise Phaser in the browser.
  useEffect(() => {
    let alive = true;
    let room: any = null;
    let game: any = null;

    let snapshot: Snapshot = {
      target: 'APPLE',
      score: 0,
      words: [],
      catcherX: 0.5,
      remaining: 60,
    };

    async function initialise() {
      try {
        // Connect to the Colyseus game server.
        const joinedRoom = await gameClient().joinById(roomId);

        if (!alive) {
          joinedRoom.leave();
          return;
        }

        room = joinedRoom;
        setConnected(true);

        // Receive authoritative game state from the server.
        room.onMessage('game-state', (state: Snapshot) => {
          if (!alive) return;

          snapshot = state;

          setScore(state.score);
          setTarget(state.target);
          setRemaining(state.remaining);
        });

        // Import Phaser only in the browser.
        const Phaser = await import('phaser');

        if (!alive || !host.current) return;

        class CatchScene extends Phaser.Scene {
          items: Map<string, any> = new Map();
          catcher: any;

          constructor() {
            super('catch');
          }

          create() {
            const width = this.scale.width;
            const height = this.scale.height;

            // Background.
            this.add.rectangle(
              width / 2,
              height / 2,
              width,
              height,
              0xeaf5ff
            );

            // Background decoration.
            for (let i = 0; i < 14; i++) {
              this.add.circle(
                (i * 83) % width,
                (i * 127) % height,
                2,
                0xc9d8ee
              );
            }

            // Game title.
            this.add.text(
              24,
              20,
              'CATCH THE WORD',
              {
                fontFamily: 'Nunito',
                fontSize: '22px',
                color: '#28304b',
                fontStyle: 'bold',
              }
            );

            // Catcher basket.
            this.catcher = this.add.container(
              width / 2,
              height - 80
            );

            this.catcher.add(
              this.add.ellipse(
                0,
                0,
                170,
                42,
                0x7057e8
              )
            );

            this.catcher.add(
              this.add.ellipse(
                0,
                -8,
                150,
                30,
                0x9d8cff
              )
            );
          }

          update() {
            const width = this.scale.width;
            const height = this.scale.height;

            // Move catcher using server-provided coordinates.
            if (this.catcher) {
              this.catcher.x = Phaser.Math.Clamp(
                snapshot.catcherX * width,
                90,
                width - 90
              );
            }

            // Create and update falling words.
            const liveWords = new Set(
              snapshot.words.map((word) => word.id)
            );

            snapshot.words.forEach((word) => {
              let item = this.items.get(word.id);

              if (!item) {
                item = this.add.container(
                  word.x * width,
                  word.y * height
                );

                item.add(
                  this.add.circle(
                    0,
                    0,
                    37,
                    0xffffff
                  )
                );

                item.add(
                  this.add.text(
                    0,
                    0,
                    word.emoji,
                    {
                      fontSize: '32px',
                    }
                  ).setOrigin(0.5)
                );

                item.add(
                  this.add.text(
                    0,
                    48,
                    word.word,
                    {
                      fontFamily: 'Nunito',
                      fontSize: '15px',
                      color: '#28304b',
                      fontStyle: 'bold',
                    }
                  ).setOrigin(0.5)
                );

                this.items.set(word.id, item);
              }

              item.setPosition(
                word.x * width,
                word.y * height
              );
            });

            // Remove words no longer present on the server.
            this.items.forEach((item, id) => {
              if (!liveWords.has(id)) {
                item.destroy();
                this.items.delete(id);
              }
            });
          }
        }

        // Start Phaser.
        game = new Phaser.Game({
          type: Phaser.AUTO,
          parent: host.current,
          width: 960,
          height: 540,
          backgroundColor: '#eaf5ff',

          scale: {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH,
          },

          scene: [CatchScene],
        });

      } catch (error) {
        console.error('Game initialisation failed:', error);

        if (alive) {
          setConnected(false);
        }
      }
    }

    initialise();

    return () => {
      alive = false;

      room?.leave();

      if (game) {
        game.destroy(true);
        game = null;
      }
    };
  }, [roomId]);

  return (
    <section className="game-wrap">
      <div
        className="row"
        style={{
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <div>
          <span className="pill">
            {connected
              ? 'PHONE CONNECTED'
              : 'WAITING FOR PLAYER'}
          </span>

          <h2 style={{ margin: '10px 0' }}>
            Find: {target}
          </h2>
        </div>

        <div className="row">
          <div className="status">
            ⭐ {score} points
          </div>

          <div className="status">
            ⏱ {remaining}s
          </div>
        </div>
      </div>

      <div
        ref={host}
        className="game-canvas"
      />

      <p className="muted">
        The game server controls the falling words
        and validates every catch.
      </p>
    </section>
  );
}
