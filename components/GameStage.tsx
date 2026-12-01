
'use client';

import { useEffect, useRef, useState } from 'react';

type Word = {
  id: string;
  word: string;
  emoji: string;
  x: number;
  y: number;
};

type GameStatus = 'waiting' | 'playing' | 'finished';

type Snapshot = {
  status: GameStatus;
  target: string;
  score: number;
  words: Word[];
  catcherX: number;
  remaining: number;
  players: number;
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
  const [gameStatus, setGameStatus] = useState<GameStatus>('waiting');
  const [players, setPlayers] = useState(1);

  // Speak the target word only while the game is playing.
  useEffect(() => {
    if (
      gameStatus !== 'playing' ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }

    const utterance = new SpeechSynthesisUtterance(
      target.toLowerCase()
    );

    utterance.lang = 'en-GB';

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);

    return () => {
      window.speechSynthesis.cancel();
    };
  }, [target, gameStatus]);

  // Listen to the host's existing Colyseus connection.
  useEffect(() => {
    if (!room || !host.current) return;

    let alive = true;
    let game: any = null;

    let snapshot: Snapshot = {
      status: 'waiting',
      target: 'APPLE',
      score: 0,
      words: [],
      catcherX: 0.5,
      remaining: 60,
      players: 1,
    };

    async function initialise() {
      try {
        // The host page already joined this room.
        // Do not call create() or joinById() here.

        room.onMessage('game-state', (state: Snapshot) => {
          if (!alive) return;

          snapshot = state;

          setScore(state.score);
          setTarget(state.target);
          setRemaining(state.remaining);
          setGameStatus(state.status);
          setPlayers(state.players);
        });

        // Load Phaser in the browser only.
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

            // Only render falling words while playing.
            const words =
              snapshot.status === 'playing'
                ? snapshot.words || []
                : [];

            const liveWords = new Set(
              words.map((word) => word.id)
            );

            words.forEach((word) => {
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

            // Remove words no longer present in server state.
            this.items.forEach((item, id) => {
              if (!liveWords.has(id)) {
                item.destroy();
                this.items.delete(id);
              }
            });
          }
        }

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

        if (alive) {
          setConnected(true);
        }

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
              ? 'GAME DISPLAY READY'
              : 'LOADING GAME DISPLAY'}
          </span>

          <h2 style={{ margin: '10px 0' }}>
            {gameStatus === 'playing'
              ? `Find: ${target}`
              : gameStatus === 'finished'
                ? 'Game finished!'
                : 'Waiting for players'}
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

      {gameStatus === 'waiting' && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h3>Ready to play? 🍎</h3>

          <p className="muted">
            Waiting for the host to start the game.
            Connect a phone using the QR code.
          </p>

          <p>
            Connected players: <strong>{players}</strong>
          </p>
        </div>
      )}

      {gameStatus === 'finished' && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h3>Great playing! 🎉</h3>

          <p>
            Final score: <strong>{score} points</strong>
          </p>

          <p className="muted">
            The host can start another game using Play Again.
          </p>
        </div>
      )}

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
