// src/sim/ants.ts
import { ROLE } from './types';
import { P } from './params';
import {
  idx, clamp, W, H, cell, food, lodes,
  homeP, foodP, avoidP, ants, queen,
  addColonyFood, markTerrainDirty, inBounds, surfaceY
} from './world';

const norm = (a:number)=> Math.atan2(Math.sin(a), Math.cos(a));
const HUNGER_LIMIT = 60; // seconds

function rand(ant:any){ return (ant.rng && typeof ant.rng.quick === 'function') ? ant.rng.quick() : Math.random(); }

/** Bresenham-like line of sight to check for dirt blocking between two cells */
function lineOfSight(x0:number,y0:number,x1:number,y1:number): boolean{
  let dx=Math.abs(x1-x0), dy=Math.abs(y1-y0);
  let sx = x0<x1?1:-1, sy = y0<y1?1:-1;
  let err = dx - dy;
  while(true){
    const k = idx(x0,y0);
    if(cell[k]===1) return false; // dirt blocks
    if(x0===x1 && y0===y1) break;
    const e2 = 2*err;
    if(e2 > -dy){ err -= dy; x0 += sx; }
    if(e2 <  dx){ err += dx; y0 += sy; }
  }
  return true;
}

function tryStep(ant:any, nx:number, ny:number){
  // never go above grass
  const sY = surfaceY();
  if ((ny|0) < sY) return false;

  if(nx < 1) nx += W-2; if(nx > W-2) nx -= W-2; ny = clamp(ny,1,H-2);
  const k = idx(nx|0, ny|0); const c = cell[k];

  // AIR/GRASS: free move
  if(c===0 || c===2){ ant.x=nx; ant.y=ny; return true; }

  // DIRT: dig (carriers dig cheaper to get home fast)
  if(c===1 && ant.role!==ROLE.SOLDIER){
    const cost = ant.carrying ? P.energyDrain*4 : P.energyDrain*12;
    if(ant.energy > cost || ant.carrying){ // carriers dig even when low
      cell[k]=0; markTerrainDirty(k);
      ant.energy = Math.max(0, ant.energy - cost);
      ant.x=nx; ant.y=ny; return true;
    }
  }
  return false;
}

/** Three-ray sampling; explorers use FOOD - AVOID; carriers use HOME only */
function smellTurn(ant:any){
  const a = ant.a, sa = P.senseAngle, d = P.senseDist;

  const ax = ant.x + Math.cos(a)*d, ay = ant.y + Math.sin(a)*d;
  const lx = ant.x + Math.cos(a-sa)*d, ly = ant.y + Math.sin(a-sa)*d;
  const rx = ant.x + Math.cos(a+sa)*d, ry = ant.y + Math.sin(a+sa)*d;

  const ia = idx(clamp(ax|0,1,W-2), clamp(ay|0,1,H-2));
  const il = idx(clamp(lx|0,1,W-2), clamp(ly|0,1,H-2));
  const ir = idx(clamp(rx|0,1,W-2), clamp(ry|0,1,H-2));

  let va:number, vl:number, vr:number;
  if (ant.carrying) { // homing
    va = homeP[ia]; vl = homeP[il]; vr = homeP[ir];
  } else {            // exploring: avoid blue
    va = foodP[ia] - (P.avoidWeight ?? 1.1) * (avoidP[ia] || 0);
    vl = foodP[il] - (P.avoidWeight ?? 1.1) * (avoidP[il] || 0);
    vr = foodP[ir] - (P.avoidWeight ?? 1.1) * (avoidP[ir] || 0);
  }

  let turn = 0;
  if(vl > va && vl > vr) turn = -1;
  else if(vr > va && vr > vl) turn = +1;

  const u = rand(ant);
  const tr = P.minTurn + u * (P.maxTurn - P.minTurn);
  ant.a = norm(ant.a + turn * tr);

  if(turn === 0 && rand(ant) < 0.3){
    const dir = rand(ant) < 0.5 ? -1 : 1;
    ant.a = norm(ant.a + dir * P.stayCourseWander);
  }
}

function wander(ant:any){
  if(rand(ant) < P.wanderChance){
    const dir = rand(ant) < 0.5 ? -1 : 1;
    ant.a = norm(ant.a + dir * P.wanderAmount);
  }
}

function visibleFoodBias(ant:any){
  if(ant.carrying) return false;
  const vd = Math.max(1, P.senseDist|0);
  const half = P.senseAngle;
  const base = ant.a;
  let found=false, bestR2=1e9, bx=0, by=0;
  const ix = ant.x|0, iy = ant.y|0;
  const vd2 = vd*vd;

  for(let dy=-vd; dy<=vd; dy++){
    for(let dx=-vd; dx<=vd; dx++){
      if(dx*dx + dy*dy > vd2) continue;
      const nx = ix+dx, ny = iy+dy;
      if(!inBounds(nx,ny)) continue;
      const k = idx(nx,ny);
      const amt = food[k] + lodes[k]*0.5;
      if(amt <= 0.5) continue;

      const ang = Math.atan2(ny - ant.y, nx - ant.x);
      const dAng = Math.atan2(Math.sin(ang-base), Math.cos(ang-base));
      if(Math.abs(dAng) <= half && lineOfSight(ix,iy,nx,ny)){
        const r2 = dx*dx + dy*dy;
        if(r2 < bestR2){ bestR2=r2; bx=Math.cos(ang); by=Math.sin(ang); found=true; }
      }
    }
  }
  if(found){
    const desired = Math.atan2(by, bx);
    const diff = Math.atan2(Math.sin(desired-ant.a), Math.cos(desired-ant.a));
    ant.a = norm(ant.a + diff * 0.7);
  }
  return found;
}

function maybeBranchInDirt(ant:any){
  if(ant.carrying) return;
  const fx = ant.x + Math.cos(ant.a);
  const fy = ant.y + Math.sin(ant.a);
  const fk = idx(clamp(fx|0,1,W-2), clamp(fy|0,1,H-2));
  if(cell[fk] === 1 && rand(ant) < 0.25){
    const dir = rand(ant) < 0.5 ? -1 : 1;
    ant.a = norm(ant.a + dir * (P.senseAngle*0.8));
  }
}

function trailWeight(ant:any){
  const d = ant.distanceTraveled ?? 0;
  let t = d > P.trailDecayRange ? 1 : d / P.trailDecayRange;
  if(t < P.trailTransparencyFloor) t = 0;
  return 1 - t;
}

// gentle direct homing toward the queen when carrying
function biasTowardQueen(ant:any, mult=0.5){
  if(!queen || !ant.carrying) return;
  const ang = Math.atan2(queen.y - ant.y, queen.x - ant.x);
  const diff = Math.atan2(Math.sin(ang - ant.a), Math.cos(ang - ant.a));
  ant.a = norm(ant.a + diff * mult);
}

/** If an explorer walks many steps with no food locally, drop AVOID (blue). */
function maybeMarkEmpty(ant:any){
  if (ant.carrying) { ant.noFoodSteps = 0; return; }
  const k = idx(ant.x|0, ant.y|0);
  const local = food[k] + lodes[k];
  if (local > 0.2) { ant.noFoodSteps = 0; return; }
  ant.noFoodSteps = (ant.noFoodSteps ?? 0) + 1;

  const onDeadTrail = foodP[k] > 1.2 && local < 0.1;
  const steps = (P.emptyMarkSteps ?? 24);
  if (onDeadTrail || ant.noFoodSteps > steps) {
    const dep = P.avoidDeposit ?? 0.45;
    avoidP[k] = Math.min(P.maxP, avoidP[k] + dep);
    ant.noFoodSteps = Math.max(0, (ant.noFoodSteps ?? 0) - 8);
  }
}

export function updateAnt(ant:any, dt:number){
  // starvation & energy
  if(!ant.carrying) ant.hungerT = (ant.hungerT ?? 0) + dt;  // pause hunger when carrying
  const drainMult = ant.carrying ? 0.4 : 1.0;               // carriers burn slower
  ant.energy -= P.energyDrain * dt * drainMult;

  if(!ant.carrying && (ant.hungerT ?? 0) > HUNGER_LIMIT){
    const k=idx(ant.x|0, ant.y|0); food[k]+=2; ant._dead=true; return;
  }
  if(!ant.carrying && ant.energy<=0){
    const k=idx(ant.x|0, ant.y|0); food[k]+=2; ant._dead=true; return;
  }
  if(ant.carrying && ant.energy<=0){
    // don't die while carrying; keep a tiny floor so digging still works
    ant.energy = 0.01;
  }

  // scouting + heading
  ant.exploreTimer = (ant.exploreTimer ?? 0) - dt;
  if((ant.mode ?? 'explore') === 'explore' && ant.exploreTimer <= 0){
    const dir = rand(ant) < 0.5 ? -1 : 1;
    ant.a = norm(ant.a + dir * P.senseAngle * (0.7 + rand(ant)*0.6));
    ant.exploreTimer = 0.6 + rand(ant)*1.2;
  }

  // move intent
  wander(ant);
  if(!visibleFoodBias(ant)) smellTurn(ant);
  maybeBranchInDirt(ant);
  biasTowardQueen(ant, 0.6); // stronger homing when carrying

  // If carrying and making no progress to queen, re-aim & carve
  if(ant.carrying && queen){
    const dx = queen.x - ant.x, dy = queen.y - ant.y;
    const dist = Math.hypot(dx,dy);
    const last = ant._lastQD ?? (dist + 1);
    const improving = dist < last - 0.1;
    ant._stuckFor = improving ? 0 : (ant._stuckFor ?? 0) + 1;
    ant._lastQD = dist;

    if(ant._stuckFor > 18){
      // face directly to queen and try to dig straight
      ant.a = norm(Math.atan2(dy, dx));
      ant._stuckFor = 0;
      ant.dropsToSkip = 2; // small skip to avoid over-depositing while turning
    }
  }

  // move/dig
  const step = P.speed * (ant.role===ROLE.SOLDIER ? 1.15 : 1.0);
  const nx = ant.x + Math.cos(ant.a)*step;
  const ny = ant.y + Math.sin(ant.a)*step;
  tryStep(ant, nx, ny);

  ant.distanceTraveled = (ant.distanceTraveled ?? 0) + step;

  // reverse very long trips (keeps tunnels braided)
  if(rand(ant) < 0.01 && (ant.distanceTraveled ?? 0) > 500){
    const percentOut = ((ant.distanceTraveled ?? 0) - 500) / 500;
    if(rand(ant) * percentOut > (1 - 0.01)){
      ant.distanceTraveled! -= 100;
      ant.a = norm(ant.a + Math.PI);
    }
  }

  // trails: ALL ants (carrying -> FOOD red, exploring -> HOME green)
  if(ant.dropsToSkip && ant.dropsToSkip > 0){
    ant.dropsToSkip!--;
  } else if (rand(ant) < (1 / Math.max(1, P.trailDropRate))) {
    const k = idx(ant.x|0, ant.y|0);
    const w = trailWeight(ant);
    if(w > 0){
      if(ant.carrying) foodP[k] = Math.min(P.maxP, foodP[k] + P.deposit * w);
      else             homeP[k] = Math.min(P.maxP, homeP[k] + P.deposit * w);
    }
  }

  const k = idx(ant.x|0, ant.y|0);

  // mine lodes
  if(!ant.carrying && lodes[k] > 1){
    ant.carrying = true; ant.mode = 'carry';
    const take = Math.min(3, lodes[k]); lodes[k]-=take;
    foodP[k] = Math.min(P.maxP, foodP[k] + 3.5);
    ant.hungerT = 0; // reset starvation timer on pickup
  }

  // pick up food
  if(!ant.carrying && food[k] > 0.5){
    ant.carrying = true; ant.mode = 'carry';
    const take = Math.min(3, food[k]); food[k] -= take;
    foodP[k] = Math.min(P.maxP, foodP[k] + 2.5);
    ant.hungerT = 0; // reset starvation timer on pickup
  }

  // mark empty areas with avoid (blue)
  maybeMarkEmpty(ant);

  // deposit to queen -> refuel + reset hunger (queen can be moving or settled)
  if(queen && ant.carrying){
    const dx=ant.x-queen.x, dy=ant.y-queen.y;
    if(dx*dx+dy*dy<36){
      ant.carrying=false; addColonyFood(1);
      ant.hungerT = 0;
      ant.energy = 1.2;
      const out = Math.atan2(ant.y - queen.y, ant.x - queen.x);
      ant.a = norm(out + (rand(ant) - 0.5) * (P.senseAngle*0.8));
      ant.mode = 'explore';
      ant.exploreTimer = 0.2 + rand(ant)*0.6;
      ant.distanceTraveled = 0;
      ant.dropsToSkip = 0;
      ant._stuckFor = 0;
    }
  }

  // soldier halo
  if(ant.role===ROLE.SOLDIER && queen){
    const dx=queen.x-ant.x, dy=queen.y-ant.y; const dist=Math.hypot(dx,dy); const targetR=14;
    ant.a = norm(ant.a + (dist<targetR?+0.05:-0.05));
  }
}

export function cullDead(){
  for(let i=ants.length-1;i>=0;i--) if(ants[i]._dead) ants.splice(i,1);
}
