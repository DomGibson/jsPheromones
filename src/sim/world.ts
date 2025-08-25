// src/sim/world.ts
import { CELL, ROLE, Ant, Queen } from './types';
import * as sr from 'seedrandom';

function makeRng(seed: string) {
  const mod: any = sr as any;
  const fn = (mod && (mod.default ?? mod)) as any;
  const r: any = typeof fn === 'function' ? fn(seed) : Math.random;
  if (typeof r.quick !== 'function') {
    const q: any = typeof r === 'function' ? r : Math.random;
    const prng: any = () => q();
    prng.quick = prng;
    return prng;
  }
  return r;
}

export const cellSize = 3;           // pixels per cell
export const W = 320, H = 200;

// ---- Tile system (render incrementally) ----
export const TILE_C = 16;            // cells per tile edge (tweak to taste)
export const TW = Math.ceil(W / TILE_C);
export const TH = Math.ceil(H / TILE_C);

// Dirty flags per tile (0/1). Separate sets for terrain & fields (pheromones/food)
const terrainDirtyTiles = new Uint8Array(TW * TH);
const fieldDirtyTiles   = new Uint8Array(TW * TH);

// Utility to convert cell x,y to tile index
function tileIndexForXY(x:number, y:number){
  const tx = Math.min(TW-1, Math.max(0, (x / TILE_C) | 0));
  const ty = Math.min(TH-1, Math.max(0, (y / TILE_C) | 0));
  return ty * TW + tx;
}
function markTileDirty(tiles: Uint8Array, x:number, y:number){
  tiles[tileIndexForXY(x,y)] = 1;
}
function markTileDirtyByIndex(tiles: Uint8Array, k:number){
  const x = k % W, y = (k / W) | 0;
  tiles[tileIndexForXY(x,y)] = 1;
}
// Merge contiguous dirty tiles into horizontal stripes → pixel rects
function popDirtyRects(tiles: Uint8Array){
  const rects: {x:number,y:number,w:number,h:number}[] = [];
  for(let ty=0; ty<TH; ty++){
    let tx=0;
    while(tx<TW){
      // find run start
      while(tx<TW && tiles[ty*TW+tx]===0) tx++;
      if(tx>=TW) break;
      const runStart = tx;
      // find run end
      while(tx<TW && tiles[ty*TW+tx]===1){ tiles[ty*TW+tx]=0; tx++; }
      const runTiles = tx - runStart;
      const x = runStart * TILE_C;
      const y = ty * TILE_C;
      const w = Math.min(W - x, runTiles * TILE_C);
      const h = Math.min(H - y, TILE_C);
      rects.push({ x, y, w, h });
    }
  }
  return rects;
}

// Expose helpers for the renderer
export function popDirtyTerrainRects(){ return popDirtyRects(terrainDirtyTiles); }
export function popDirtyFieldRects(){   return popDirtyRects(fieldDirtyTiles);   }
export function markAllTilesDirty(){
  terrainDirtyTiles.fill(1);
  fieldDirtyTiles.fill(1);
}

// --------------------------------------------

export const cell  = new Uint8Array(W * H);
export const food  = new Float32Array(W * H);
export const lodes = new Float32Array(W * H);
export const homeP = new Float32Array(W * H);
export const foodP = new Float32Array(W * H);
export const homeP2 = new Float32Array(W * H);
export const foodP2 = new Float32Array(W * H);
export const avoidP  = new Float32Array(W * H); // "nothing here" pheromone (blue)
export const avoidP2 = new Float32Array(W * H);

export let ants: Ant[] = [];
export let queen: Queen | null = null;
let colonyFood = 0;

// Keep cell-level dirty list (optional; mostly for compatibility with older renderer)
export const terrainDirty: number[] = [];

export const idx   = (x:number,y:number)=> y*W + x;
export const inBounds = (x:number,y:number)=> x>=0 && x<W && y>=0 && y<H;
export const clamp = (v:number,a:number,b:number)=> v<a?a:(v>b?b:v);
export const rnd   = (min:number,max:number)=> Math.random()*(max-min)+min;

export function getColonyFood(){ return colonyFood; }
export function addColonyFood(v:number){ colonyFood += v; }
export function spendColonyFood(cost:number){ if(colonyFood >= cost){ colonyFood -= cost; return true;} return false; }

// Mark terrain cell dirty (digging etc.)
export function markTerrainDirty(k:number){
  terrainDirty.push(k);
  markTileDirtyByIndex(terrainDirtyTiles, k);
}

// Mark fields dirty when arrays change (pheromone deposits, food/lode changes)
export function markFieldDirtyAtIndex(k:number){ markTileDirtyByIndex(fieldDirtyTiles, k); }
export function markFieldDirtyXY(x:number,y:number){ markTileDirty(fieldDirtyTiles, x, y); }

export function surfaceY(): number { return Math.floor(H*0.22); }
export function settleLineY(): number { return Math.floor(H*0.60); }

export function clearArrays(){
  cell.fill(0); food.fill(0); lodes.fill(0);
  homeP.fill(0); foodP.fill(0);
  homeP2.fill(0); foodP2.fill(0);
  avoidP.fill(0); avoidP2.fill(0);
  terrainDirty.length = 0;
  terrainDirtyTiles.fill(0);
  fieldDirtyTiles.fill(0);
}

function seedLodeBlob(cx:number, cy:number, rx:number, ry:number){
  const minx = Math.max(1, cx - rx), maxx = Math.min(W-2, cx + rx);
  const miny = Math.max(1, cy - ry), maxy = Math.min(H-2, cy + ry);
  for(let y=miny; y<=maxy; y++){
    for(let x=minx; x<=maxx; x++){
      const dx = (x - cx) / Math.max(1, rx);
      const dy = (y - cy) / Math.max(1, ry);
      const r2 = dx*dx + dy*dy;
      const jitter = (Math.random() - 0.5) * 0.25;
      if (r2 <= 1 + jitter) {
        const k = idx(x,y);
        if (cell[k] === CELL.DIRT) {
          const falloff = Math.max(0.2, 1 - Math.sqrt(Math.max(0, r2)));
          lodes[k] += (20 + Math.random()*60) * falloff;
          markFieldDirtyAtIndex(k); // lode visuals live in the food overlay
        }
      }
    }
  }
}

function seedRandomLodes(surfaceBand:number, count=18){
  const sY = surfaceY();
  const minY = sY + surfaceBand + 5;
  for(let i=0;i<count;i++){
    const wPx = 2 + Math.random() * 48;             // 2..50 px
    const hPx = 2 + Math.random() * 48;
    const rx = Math.max(1, Math.round((wPx / cellSize) / 2));
    const ry = Math.max(1, Math.round((hPx / cellSize) / 2));

    const cyMin = minY + ry;
    const cyMax = H - 2 - ry;
    if (cyMax <= cyMin) continue;
    const cx = Math.floor(1 + rx + Math.random() * Math.max(1, W - (2*rx + 2)));
    const cy = Math.floor(cyMin + Math.random() * Math.max(1, cyMax - cyMin));
    seedLodeBlob(cx, cy, rx, ry);
  }
}

export function initWorld(surfaceBand:number, initialWorkers:number){
  clearArrays();
  const sY = surfaceY();

  // Terrain fill
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const k = idx(x,y);
      if(y < sY) cell[k] = CELL.AIR;
      else if(y < sY + surfaceBand) cell[k] = CELL.GRASS;
      else cell[k] = CELL.DIRT;
    }
  }

  // Mark all tiles dirty for the first full build
  markAllTilesDirty();

  // Larger, random lode blobs (2..50 px noisy ellipses)
  seedRandomLodes(surfaceBand, 18);

  // Queen starts on the top grass row and will dig toward settleLineY()
  const qx = (W/2)|0; const qy = sY;
  queen = {
    x: qx+0.5, y: qy+0.5,
    settled: false, tSpawn: 0,
    phase: 'surface_walk', tPhase: 0,
    targetDepth: settleLineY()
  };

  // Workers spawn along the grass top so they drop and burrow
  ants = [];
  for(let i=0;i<initialWorkers;i++){
    const x = (Math.random()*W)|0;
    ants.push(newAnt(ROLE.WORKER, x, qy));
  }

  colonyFood = 0;
}

let antSeq = 0;

export function newAnt(role:ROLE, x:number, y:number): Ant{
  const rng = makeRng(`${Date.now()}-${antSeq++}`);
  return {
    role,
    x:x+0.5, y:y+0.5,
    a:rng.quick()*Math.PI*2,
    carrying:false,
    energy:rnd(0.7,1.0),
    mode:'explore',
    exploreTimer: 1 + rng.quick()*2,
    distanceTraveled: 0,
    cumulativeAngle: 0,
    dropsToSkip: 0,
    rng,
    hungerT: 0,
  };
}

export function spawnAnts(count:number, role:ROLE, aroundX:number, aroundY:number){
  for(let i=0;i<count;i++){
    const sx = clamp((aroundX + (Math.random()*9-4))|0, 1, W-2);
    const sy = clamp((aroundY + (Math.random()*5-2))|0, 1, H-2);
    ants.push(newAnt(role, sx, sy));
  }
}

export function dropFoodOnSurface(cx:number, amount=40){
  const y = surfaceY();
  const x = clamp(cx,0,W-1);
  const k = idx(x, y);
  food[k] += amount;
  markFieldDirtyXY(x, y);
}

export function dropFood(cx:number, cy:number, amount=40){
  if(!inBounds(cx,cy)) return;
  const x = cx|0, y = cy|0;
  const k = idx(x,y);
  food[k] += amount;
  markFieldDirtyAtIndex(k);
}
