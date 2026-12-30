// Staged scenes for the entry screenshots (?shot=cover|aim|score). Each one
// is a real mid-match position rendered by the normal game: cover shows a
// stone being swept into a busy house, aim shows the delivery preview from
// the hack, score shows a finished end with counting stones ringed in gold.
import { TEE_Y } from './config.js';

export const SHOTS = {
  cover: {
    end: 3, hammer: 0, scores: [4, 3], thrown: [6, 6], turnTeam: 0,
    endScores: [[2, 0], [0, 2], null, null],
    cameraY: TEE_Y - 4.3, phase: 'slide', sweeping: true, spin: 0.7,
    message: 'SWEEP! SWEEP!', subMessage: 'End 3 · hammer is yours · red counting two',
    stones: [
      // [team, x, y, vx, vy, spin] — the delivered red stone is last.
      [1, 0.42, TEE_Y + 0.55, 0, 0, -0.7],
      [0, -0.38, TEE_Y + 0.18, 0, 0, 0.7],
      [0, 0.95, TEE_Y - 0.72, 0, 0, -0.7],
      [1, -1.25, TEE_Y - 0.35, 0, 0, 0.7],
      [1, 0.18, TEE_Y - 2.55, 0, 0, -0.7],   // yellow guard
      [0, -0.72, TEE_Y + 1.18, 0, 0, 0.7],
      [1, 1.42, TEE_Y + 0.95, 0, 0, -0.7],
      [0, -0.16, TEE_Y - 1.72, 0.10, 0.86, 0.7],
    ],
    deliveredIndex: 7,
    brushFrom: [0.34, TEE_Y - 5.4],
  },
  aim: {
    end: 2, hammer: 1, scores: [2, 0], thrown: [3, 3], turnTeam: 0,
    endScores: [[2, 0], null, null, null],
    cameraY: 3.4, phase: 'aim', sweeping: false, spin: -0.8,
    aimAngle: 0.045, power: 0.52,
    message: 'YOUR SHOT', subMessage: 'Draw around the guard — Q/E for curl, hold to charge',
    stones: [
      [1, -0.30, TEE_Y + 0.42, 0, 0, 0.7],
      [0, 0.66, TEE_Y - 0.30, 0, 0, -0.7],
      [1, 0.05, TEE_Y - 2.7, 0, 0, 0.7],
      [0, 0, 0, 0, 0, -0.8],
    ],
    deliveredIndex: 3,
  },
  score: {
    end: 4, hammer: 1, scores: [7, 5], thrown: [8, 8], turnTeam: 1,
    endScores: [[2, 0], [0, 2], [3, 0], [2, 3]],
    cameraY: TEE_Y - 1.4, phase: 'settle', sweeping: false, spin: 0.7,
    message: 'YOU SCORE 2!', subMessage: 'End 4 · hammer passes to the rival',
    counting: [0, 1],
    stones: [
      [0, -0.22, TEE_Y + 0.30, 0, 0, 0.7],
      [0, 0.48, TEE_Y - 0.42, 0, 0, -0.7],
      [1, -0.85, TEE_Y - 0.75, 0, 0, 0.7],
      [1, 1.05, TEE_Y + 0.72, 0, 0, -0.7],
      [0, -1.35, TEE_Y + 0.55, 0, 0, -0.7],
      [1, 0.30, TEE_Y - 2.5, 0, 0, 0.7],
      [0, 1.55, TEE_Y - 1.15, 0, 0, 0.7],
    ],
    deliveredIndex: -1,
    brushFrom: [-0.5, TEE_Y - 4.6],
    brushTo: [-0.24, TEE_Y - 0.6],
  },
};
