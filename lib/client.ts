import { Client } from 'colyseus.js';
export const SERVER_URL = process.env.NEXT_PUBLIC_GAME_SERVER_URL || 'ws://localhost:2567';
export const gameClient = () => new Client(SERVER_URL);
