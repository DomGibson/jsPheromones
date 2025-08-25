// src/sim/params.ts
import { Config } from '../config';
const deg = (d:number) => d * Math.PI / 180;

export const P = {
  // world / colony
  surfaceBand: 4,
  workers: Config.AntsToSpawn,
  soldierRatio: 0.12,

  // timing
  frameRate: Config.FrameRate,
  decayIntervalSteps: Config.TrailDecayInterval,

  // pheromones
  evap: (Config.AlphaPerDecay / 255) * 0.8,
  diffuse: 0.05,
  maxP: Config.MaxPheromone ?? 8,

  // movement / sensing
  senseAngle: deg(Config.ViewAngle),
  senseDist: Config.ViewDistance,
  speed: Config.AntStepDistance,

  // AntGame-style knobs
  minTurn: deg(Config.MinSmellTurnRate),
  maxTurn: deg(Config.MaxSmellTurnRate),
  stayCourseWander: deg(Config.StayOnCourseWanderAmount),
  wanderChance: Config.AntWanderChance,
  wanderAmount: deg(Config.AntWanderAmount),

  // trail behaviour
  trailDropRate: Config.TrailDropRate,          // 1 in N steps
  trailDecayRange: Config.TrailDecayRange,      // for distance-based weight
  trailTransparencyFloor: Config.TrailTransparencyFloor,
  deposit: 0.35,     
  avoidDeposit: 0.45,         // how strong a single blue drop is
  avoidWeight: 1.1,           // how strongly explorers avoid blue
  emptyMarkSteps: 24,         // steps of "no food seen" before dropping blue                           // << add this: per-drop strength

  // perf
  updateBatches: Config.UpdateBatches ?? 2,

  // energy
  energyDrain: 0.0025,

  // gravity off (per your requirement)
  gravityBias: 0,
};
