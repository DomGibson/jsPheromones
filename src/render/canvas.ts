import {
  cellSize, W, H, cell, food, lodes, homeP, foodP, /* add: */ ants, queen,
  clamp, terrainDirty, surfaceY
} from '../sim/world';
import { ROLE } from '../sim/types';

// -------- Offscreen layers --------
const terrainCanvas = document.createElement('canvas');
terrainCanvas.width = W; terrainCanvas.height = H;
const tctx = terrainCanvas.getContext('2d', { willReadFrequently: true })!;

const pherCanvas = document.createElement('canvas');
pherCanvas.width = W; pherCanvas.height = H;
const pctx = pherCanvas.getContext('2d', { willReadFrequently: true })!;

const foodCanvas = document.createElement('canvas');
foodCanvas.width = W; foodCanvas.height = H;
const fctx = foodCanvas.getContext('2d', { willReadFrequently: true })!;

// -------- Persistent ImageData buffers (no per-tick allocations) --------
let terrainImg = tctx.createImageData(W, H);
const terrainData = terrainImg.data;

const pimg = pctx.createImageData(W, H);
const pdata = pimg.data;

const fimg = fctx.createImageData(W, H);
const fdata = fimg.data;

// -------- Helpers --------
function colorForCell(v: number) {
  // 0 AIR, 2 GRASS, 1 DIRT
  if (v === 0) return [6, 8, 11, 255];
  if (v === 2) return [10, 45, 10, 255];
  return [42, 26, 18, 255];
}

// -------- Terrain --------
export function buildTerrainOnce() {
  for (let k = 0; k < W * H; k++) {
    const off = k * 4;
    const rgba = colorForCell(cell[k]);
    terrainData[off] = rgba[0];
    terrainData[off + 1] = rgba[1];
    terrainData[off + 2] = rgba[2];
    terrainData[off + 3] = rgba[3];
  }
  tctx.putImageData(terrainImg, 0, 0);
}

export function applyTerrainDirty() {
  if (terrainDirty.length === 0) return;
  for (const k of terrainDirty) {
    const off = k * 4;
    const rgba = colorForCell(cell[k]);
    terrainData[off] = rgba[0];
    terrainData[off + 1] = rgba[1];
    terrainData[off + 2] = rgba[2];
    terrainData[off + 3] = rgba[3];
  }
  terrainDirty.length = 0;
  tctx.putImageData(terrainImg, 0, 0);
}

// -------- Overlays (pheromones + food/lodes) --------
export function rebuildPheromoneAndFood() {
  // Pheromones: mutate persistent buffer
  pdata.fill(0);
  const len = W * H;
  for (let k = 0; k < len; k++) {
    const r = clamp((foodP[k] / 8) * 255, 0, 255) | 0;
    const g = clamp((homeP[k] / 8) * 255, 0, 255) | 0;
    if (r | g) {
      const off = k * 4;
      pdata[off] = r;
      pdata[off + 1] = g;
      pdata[off + 2] = 0;
      pdata[off + 3] = 140; // semi-transparent
    }
  }
  pctx.putImageData(pimg, 0, 0);

  // Food + lodes: mutate persistent buffer
  fdata.fill(0);
  const sY = surfaceY();
  for (let k = 0; k < len; k++) {
    const off = k * 4;
    const y = (k / W) | 0;

    // Lodes (only in dirt) rendered as dim embers
    if (lodes[k] > 0.5 && cell[k] === 1) {
      const a = (clamp(lodes[k] / 160, 0.2, 0.9) * 200) | 0;
      fdata[off] = 255; fdata[off + 1] = 130; fdata[off + 2] = 50; fdata[off + 3] = a;
    }

    // Surface food (only on the grass row)
    if (y === sY && food[k] > 0.3) {
      const a = (clamp(food[k] / 40, 0.2, 1) * 255) | 0;
      fdata[off] = 250; fdata[off + 1] = 204; fdata[off + 2] = 21; fdata[off + 3] = a;
    }
  }
  fctx.putImageData(fimg, 0, 0);
}

// -------- Ant rendering --------
function drawAnt(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, a: number,
  color: string, size: number
) {
  const s = size * 0.9;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;

  // body (triangle)
  ctx.beginPath();
  ctx.moveTo(s * 0.6, 0);            // head
  ctx.lineTo(-s * 0.4, s * 0.35);    // tail left
  ctx.lineTo(-s * 0.4, -s * 0.35);   // tail right
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // antenna
  ctx.beginPath();
  ctx.moveTo(s * 0.6, 0);
  ctx.lineTo(s * 0.9, -s * 0.2);
  ctx.stroke();

  ctx.restore();
}

// -------- Main draw --------
export function draw(ctx: CanvasRenderingContext2D, showOverlay = 1) {
  ctx.imageSmoothingEnabled = false;

  // Terrain (scaled)
  ctx.drawImage(terrainCanvas, 0, 0, W, H, 0, 0, W * cellSize, H * cellSize);

  // Pheromones
  if (showOverlay === 1) {
    ctx.globalAlpha = 1;
    ctx.drawImage(pherCanvas, 0, 0, W, H, 0, 0, W * cellSize, H * cellSize);
  }

  // Food/lodes
  ctx.drawImage(foodCanvas, 0, 0, W, H, 0, 0, W * cellSize, H * cellSize);

  // Ants
  for (const a of ants) {
    const x = a.x * cellSize;
    const y = a.y * cellSize;
    const size = cellSize;
    let color = '#d1d5db'; // default
    if (a.role === ROLE.WORKER) {
      color = a.carrying ? '#22c55e' : '#ef4444'; // green with food, red without
    } else if (a.role === ROLE.SOLDIER) {
      color = '#d1d5db';
    }
    drawAnt(ctx, x, y, a.a, color, size);
  }

  // Queen ring
  if (queen) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(queen.x * cellSize, queen.y * cellSize, 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}
