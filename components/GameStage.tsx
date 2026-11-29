
'use client';

import { useEffect, useRef, useState } from 'react';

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

type GameStageProps = {
  room: any;
};

export default function GameStage({ room }: GameStageProps) {
  const host = useRef<HTMLDivElement>(null);

  const [score, setScore] = useState(0);
  const [target, setTarget] = useState('APPLE');
  const [remaining, setRemaining] = useState(60);
  const [connected, setConnected] = useState(false);

  // Speak the target word.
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

  // Listen to the host's existing Colyseus connection.
  useEffect(() => {
    if (!room || !host.current) return;

    let alive = true;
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
        // Host already joined the room.
        // Do NOT call joinById() here.

        room.onMessage('game-state', (state: Snapshot) => {
          if (!alive) return;

          snapshot = state;

          setScore(state.score);
          setTarget(state.target);
          setRemaining(state.remaining);
        });

        // Load Phaser only in the browser.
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

            // Move catcher using server coordinates.
            if (this.catcher) {
              this.catcher.x = Phaser.Math.Clamp(
                snapshot.catcherX * width,
                90,
                width - 90
              );
            }

            // Track words received from the server.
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

            // Remove words that are no longer in the server state.
            this.items.forEach((item, id) => {
              if (!liveWords.has(id)) {
                item.destroy();
                this.items.delete(id);
              }
            });
          }
        }

        // Initialise Phaser.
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

        setConnected(true);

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

      // GameStage does not own the room.
      // The host page manages the connection.

      if (game) {
        game.destroy(true);
        game = null;
      }
    };

  }, [room]);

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
              ? 'HOST CONNECTED'
              : 'CONNECTING TO GAME'}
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
