// src/sim/types.ts
export const TAU = Math.PI * 2;

export enum CELL { AIR = 0, DIRT = 1, GRASS = 2 }
export enum ROLE { QUEEN = 0, WORKER = 1, SOLDIER = 2 }

export type QueenPhase = 'surface_walk' | 'digging' | 'settled';

export interface Queen {
  x: number;
  y: number;
  settled: boolean;
  tSpawn: number;
  phase: QueenPhase;
  tPhase: number;
  targetDepth: number;
}

export type AntMode = 'explore' | 'carry';

export interface Ant {
  role: ROLE;
  x: number;
  y: number;
  a: number;
  carrying: boolean;
  energy: number;

  // behaviour state
  mode?: AntMode;
  exploreTimer?: number;

  // stats used by ants.ts (optional -> won’t break typing)
  distanceTraveled?: number;
  cumulativeAngle?: number;
  dropsToSkip?: number;
  rng?: { quick: () => number };

  // NEW: starvation clock
  hungerT?: number;

  _dead?: boolean;
}
