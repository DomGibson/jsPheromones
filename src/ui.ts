import { P } from './sim/params';

export type UI = ReturnType<typeof bindUI>;

export function bindUI(){
  const $ = <T extends HTMLElement>(id:string)=> document.getElementById(id) as T;
  const ui = {
    canvas: $('view') as HTMLCanvasElement,
    grass: $('uiGrass') as HTMLInputElement,
    workers: $('uiWorkers') as HTMLInputElement,
    soldierRatio: $('uiSoldierRatio') as HTMLInputElement,
    energyDrain: $('uiEnergyDrain') as HTMLInputElement,
    evap: $('uiEvap') as HTMLInputElement,
    diffuse: $('uiDiffuse') as HTMLInputElement,
    deposit: $('uiDeposit') as HTMLInputElement,
    // present in HTML for display only (not bound to P)
    burst: $('uiBurst') as HTMLInputElement,
    senseAngle: $('uiSenseAngle') as HTMLInputElement,
    senseDist: $('uiSenseDist') as HTMLInputElement,
    speed: $('uiSpeed') as HTMLInputElement,
    // maps to P.wanderAmount
    jitter: $('uiJitter') as HTMLInputElement,

    btnPause: $('btnPause') as HTMLButtonElement,
    btnReset: $('btnReset') as HTMLButtonElement,
    btnFood: $('btnFood') as HTMLButtonElement,
    btnClearFood: $('btnClearFood') as HTMLButtonElement,
    btnToggle: $('btnToggle') as HTMLButtonElement,
    btnAddWorkers: $('btnAddWorkers') as HTMLButtonElement,

    labels: {
      size: $('sizeLabel'),
      cell: $('cellSizeLabel'),
      workers: $('workersLabel'),
      soldierRatio: $('soldierRatioLabel'),
      energyDrain: $('energyDrainLabel'),
      evap: $('evapLabel'),
      diffuse: $('diffuseLabel'),
      deposit: $('depositLabel'),
      burst: $('burstLabel'),
      senseAngle: $('senseAngleLabel'),
      senseDist: $('senseDistLabel'),
      speed: $('speedLabel'),
      jitter: $('jitterLabel'),
      foodStock: $('foodStock'),
      queenState: $('queenState'),
      // NEW (optional if present in HTML)
      antTotal: $('antCount'),
      workersTotal: $('workersCount'),
      soldiersTotal: $('soldiersCount'),
    }
  } as const;

  // Supports optional counts; old calls still valid
  function refreshLabels(
    colonyFood:number,
    queenSettled:boolean,
    antTotal?:number,
    workersCount?:number,
    soldiersCount?:number
  ){
    ui.labels.workers!.textContent = ui.workers.value;
    ui.labels.soldierRatio!.textContent = (+ui.soldierRatio.value).toFixed(2);
    ui.labels.energyDrain!.textContent = (+ui.energyDrain.value).toFixed(4);
    ui.labels.evap!.textContent = (+ui.evap.value).toFixed(3);
    ui.labels.diffuse!.textContent = (+ui.diffuse.value).toFixed(2);
    ui.labels.deposit!.textContent = (+ui.deposit.value).toFixed(2);
    // burst is display-only
    ui.labels.burst!.textContent = (+ui.burst.value).toFixed(1);
    ui.labels.senseAngle!.textContent = ui.senseAngle.value + '°';
    ui.labels.senseDist!.textContent = ui.senseDist.value;
    ui.labels.speed!.textContent = (+ui.speed.value).toFixed(2);
    ui.labels.jitter!.textContent = ui.jitter.value + '°'; // show degrees
    ui.labels.foodStock!.textContent = Math.floor(colonyFood).toString();
    ui.labels.queenState!.textContent = queenSettled ? 'yes' : 'no';

    // optional totals if IDs exist
    if (ui.labels.antTotal && antTotal != null) {
      ui.labels.antTotal.textContent = String(antTotal);
    }
    if (ui.labels.workersTotal && workersCount != null) {
      ui.labels.workersTotal.textContent = String(workersCount);
    }
    if (ui.labels.soldiersTotal && soldiersCount != null) {
      ui.labels.soldiersTotal.textContent = String(soldiersCount);
    }
  }

  function syncParams(){
    // core sliders
    P.surfaceBand = +ui.grass.value;
    P.workers = +ui.workers.value;
    P.soldierRatio = +ui.soldierRatio.value;

    P.energyDrain = +ui.energyDrain.value;
    P.evap = +ui.evap.value;
    P.diffuse = +ui.diffuse.value;

    P.deposit = +ui.deposit.value;
    // NOTE: P.burst is not a param; keep ui.burst for display only

    // angles/dist/speed
    P.senseAngle = (+ui.senseAngle.value) * Math.PI / 180;
    P.senseDist  = +ui.senseDist.value;
    P.speed      = +ui.speed.value;

    // Map jitter (deg) -> wanderAmount (rad). This replaces P.jitter.
    P.wanderAmount = (+ui.jitter.value) * Math.PI / 180;
    // Optional: tie wanderChance to jitter if you like:
    // P.wanderChance = Math.min(0.5, (+ui.jitter.value) / 180);
  }

  return { ...ui, refreshLabels, syncParams };
}
