// src/sim/queen.ts
import {
  idx, cell, homeP, queen, spawnAnts, spendColonyFood,
  surfaceY, settleLineY, markTerrainDirty, W
} from './world';
import { ROLE, CELL } from './types';

const clamp = (v:number,a:number,b:number)=> v<a?a:(v>b?b:v);
const norm  = (a:number)=> Math.atan2(Math.sin(a), Math.cos(a));

export function updateQueen(dt: number, _surfaceBand: number, _soldierRatio: number) {
  if (!queen) return;

  // Home beacon
  const qk = idx(queen.x | 0, queen.y | 0);
  homeP[qk] = Math.max(homeP[qk], queen.settled ? 8.0 : 6.0);

  queen.tPhase += dt;

  // lazily ensure our ephemeral state
  const q:any = queen as any;
  q.walkA ??= (Math.random() * Math.PI * 2); // surface heading
  q.pauseT ??= 0;
  q.digA  ??= Math.PI * 0.5;                 // downward
  q.zigT  ??= 0;                              // zig-zag time

  if (queen.phase === 'surface_walk') {
    const sY = surfaceY();
    // occasional micro-pause
    q.pauseT = Math.max(0, q.pauseT - dt);
    if (q.pauseT <= 0 && Math.random() < 0.015) q.pauseT = 0.2 + Math.random() * 0.5;

    // meander horizontally with jitter, but keep to the grass row
    if (q.pauseT <= 0) {
      const turnJitter = (Math.random() - 0.5) * 0.25;   // random turn
      q.walkA = norm(q.walkA + turnJitter);
      // bias to horizontal (reduce vertical drift on surface)
      q.walkA = norm(q.walkA * 0.35);

      const speed = 0.25 + Math.random() * 0.45;         // units/cell per tick
      queen.x = clamp(queen.x + Math.cos(q.walkA) * speed, 1.5, W - 1.5);
    }

    queen.y = sY + 0.5;

    // nibble into ground to start a shaft now and then
    if (Math.random() < 0.06) {
      const k = idx(queen.x | 0, (queen.y + 1) | 0);
      if (cell[k] === CELL.GRASS || cell[k] === CELL.DIRT) { cell[k] = CELL.AIR; markTerrainDirty(k); }
    }

    // after a short wander, begin digging
    if (queen.tPhase > 2.5 + Math.random() * 4) {
      queen.phase = 'digging';
      queen.tPhase = 0;
      queen.targetDepth = settleLineY();
      // start pointed mostly downward with a little left/right bias
      q.digA = Math.PI * 0.5 + (Math.random() - 0.5) * 0.6;
    }
    return;
  }

  if (queen.phase === 'digging') {
    // downward-biased curved dig with zig-zag and jitter
    q.zigT += dt;
    const targetDown = Math.PI * 0.5 + Math.sin(q.zigT * (0.7 + Math.random()*0.6)) * 0.35;
    q.digA = norm(q.digA * 0.85 + targetDown * 0.15 + (Math.random() - 0.5) * 0.08);

    // move a bit faster while digging
    const step = 0.32 + Math.random() * 0.18;
    const nx = clamp(queen.x + Math.cos(q.digA) * step, 1.5, W - 1.5);
    const ny = queen.y + Math.sin(q.digA) * step;

    // carve the cell we’re entering
    const k = idx(nx | 0, ny | 0);
    if (cell[k] === CELL.DIRT || cell[k] === CELL.GRASS) { cell[k] = CELL.AIR; markTerrainDirty(k); }
    queen.x = nx; queen.y = ny;

    // occasionally widen a pocket/chamber
    if (Math.random() < 0.03) {
      const cx = queen.x | 0, cy = queen.y | 0;
      const r = 1 + (Math.random() < 0.3 ? 2 : 1); // small chance for r=3
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx*dx + dy*dy > r*r) continue;
          const kk = idx(cx + dx, cy + dy);
          if (cell[kk] === CELL.DIRT || cell[kk] === CELL.GRASS) { cell[kk] = CELL.AIR; markTerrainDirty(kk); }
        }
      }
    }

    if ((queen.y | 0) >= queen.targetDepth) {
      queen.phase = 'settled';
      queen.settled = true;
      queen.tPhase = 0;
    }
    return;
  }

  // settled: 1 food -> 1 worker, spawn at queen
  queen.tSpawn += dt;
  const cadence = 1.0;
  while (queen.tSpawn >= cadence && spendColonyFood(1)) {
    queen.tSpawn -= cadence;
    spawnAnts(1, ROLE.WORKER, queen.x | 0, queen.y | 0);
  }
}
