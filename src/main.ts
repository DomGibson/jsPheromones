// src/main.ts
import { bindUI } from './ui';
import { draw, buildTerrainOnce, applyTerrainDirty, rebuildPheromoneAndFood } from './render/canvas';
import { P } from './sim/params';
import {
  cellSize, W, H, ants, queen, getColonyFood, food,
  spawnAnts, dropFoodOnSurface, initWorld
} from './sim/world';
import { decayAndDiffuse } from './sim/fields';
import { updateQueen } from './sim/queen';
import { updateAnt, cullDead } from './sim/ants';
import { ROLE } from './sim/types';

const ui = bindUI();
ui.labels.size!.textContent = `${W} × ${H}`;
ui.labels.cell!.textContent = `${cellSize}px`;

function reset(){
  initWorld(P.surfaceBand|0, P.workers|0);
  buildTerrainOnce();
  rebuildPheromoneAndFood();
  // initial HUD paint
  const { total, workers, soldiers } = countAnts();
  ui.refreshLabels(getColonyFood(), !!(queen && queen.settled), total, workers, soldiers);
}
reset();

const canvas = ui.canvas; const ctx = canvas.getContext('2d')!;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', (e:MouseEvent) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - rect.left) / cellSize);
  if(e.button===0) { dropFoodOnSurface(x, 40); rebuildPheromoneAndFood(); }
});

let paused=false, showOverlay=1;
ui.btnPause.onclick = ()=>{ paused=!paused; ui.btnPause.textContent = paused? '▶️ Resume':'⏯️ Pause'; };
ui.btnReset.onclick = ()=> reset();
ui.btnFood.onclick = ()=>{ for(let i=0;i<16;i++){ dropFoodOnSurface((Math.random()*W)|0, Math.random()*40+20); } rebuildPheromoneAndFood(); };
ui.btnClearFood.onclick = ()=> { food.fill(0); rebuildPheromoneAndFood(); };
ui.btnToggle.onclick = ()=> showOverlay = (showOverlay+1)%2;
ui.btnAddWorkers.onclick = ()=>{
  spawnAnts(10, ROLE.WORKER, (queen!.x|0), (queen!.y|0));
  // nudge HUD immediately
  const { total, workers, soldiers } = countAnts();
  ui.refreshLabels(getColonyFood(), !!(queen && queen.settled), total, workers, soldiers);
};

[ui.grass, ui.workers, ui.soldierRatio, ui.energyDrain, ui.evap, ui.diffuse, ui.deposit, ui.burst, ui.senseAngle, ui.senseDist, ui.speed, ui.jitter]
  .forEach(el => el.addEventListener('input', ()=>{
    const { total, workers, soldiers } = countAnts();
    ui.refreshLabels(getColonyFood(), !!(queen && queen.settled), total, workers, soldiers);
  }));

// ---------- HUD helpers ----------
function countAnts(){
  let workers = 0, soldiers = 0;
  for(const a of ants){
    if(a.role === ROLE.WORKER) workers++;
    else if(a.role === ROLE.SOLDIER) soldiers++;
  }
  const total = ants.length + (queen ? 1 : 0);
  return { total, workers, soldiers };
}

// throttle HUD updates to reduce DOM churn
let hudTimer = 0;
function updateHUD(dt:number){
  hudTimer += dt;
  if(hudTimer < 0.25) return; // ~4 times/sec
  hudTimer = 0;
  const { total, workers, soldiers } = countAnts();
  ui.refreshLabels(getColonyFood(), !!(queen && queen.settled), total, workers, soldiers);
}

// ---------- Fixed timestep loop with batching ----------
const dt = 1 / P.frameRate;
let acc = 0;
let last = performance.now();
let stepCount = 0;
let batchIndex = 0;

function frame(now:number){
  const elapsed = (now-last)/1000; last = now;
  ui.syncParams();
  acc += elapsed;

  while(acc >= dt){
    if(!paused){
      updateQueen(dt, P.surfaceBand|0, P.soldierRatio);

      if(stepCount % P.decayIntervalSteps === 0){
        decayAndDiffuse(P.evap, P.diffuse);
        rebuildPheromoneAndFood();
      }

      // update only a slice of ants each tick
      const n = ants.length;
      const batches = Math.max(1, P.updateBatches|0);
      const slice = Math.ceil(n / batches);
      const start = (batchIndex * slice) % Math.max(1,n);
      const end = Math.min(n, start + slice);
      for(let i=start;i<end;i++){
        const a = ants[i];
        if(a && a.role!==ROLE.QUEEN) updateAnt(a, dt);
      }
      batchIndex = (batchIndex + 1) % batches;

      cullDead();
      applyTerrainDirty();
      updateHUD(dt);
    }
    stepCount++;
    acc -= dt;
  }

  draw(ctx, showOverlay);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
