// Aurora Curling — shared constants. The sheet is modelled in metres, compressed
// a little along its length so a draw shot takes seconds, not half a minute.
// x runs across the sheet (0 = centre line), y runs hack -> house.
export const SHEET_HALF_WIDTH = 2.375;      // 4.75 m sheet
export const HACK_Y = 0;
export const HOG_Y = 16.8;                  // far hog line
export const TEE_Y = 23.2;                  // centre of the house
export const BACK_Y = 25.05;                // back line: past it a stone is out
export const HOUSE_R = 1.83;                // 12-foot ring
export const STONE_R = 0.145;
export const FRICTION = 0.135;              // m/s^2 of ice deceleration
export const SWEEP_FRICTION = 0.096;        // sweeping polishes the ice ahead
export const CURL = 0.020;                  // lateral curl acceleration at full turn
export const RESTITUTION = 0.94;            // granite on granite is lively
export const SIM_SPEED = 2.35;              // game time runs faster than real time
export const STONES_PER_END = 8;            // per team, as in a real end
export const ENDS = 4;
export const TEAMS = [
  { name: 'YOU', short: 'AUR', color: '#e63946', dark: '#8f1d2c', light: '#ff8fa3' },
  { name: 'RIVAL', short: 'RIV', color: '#f4b41a', dark: '#9a6b06', light: '#ffd97a' },
];
export const DIFFICULTIES = [
  { name: 'CLUB', aimError: 0.030, speedError: 0.055, aggression: 0.35 },
  { name: 'PRO', aimError: 0.016, speedError: 0.030, aggression: 0.6 },
  { name: 'OLYMPIC', aimError: 0.007, speedError: 0.014, aggression: 0.85 },
];
export const BEST_KEY = 'aurora-curling-best';
