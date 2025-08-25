// src/sim/fields.ts
import { W, H, homeP, homeP2, foodP, foodP2, avoidP, avoidP2 } from './world';

/** Decay + (optional) light diffusion. Intended to be called only every Nth tick. */
export function decayAndDiffuse(evap: number, diff: number) {
  // Single pass over the interior cells; update all three fields.
  for (let y = 1; y < H - 1; y++) {
    const row = y * W;
    for (let x = 1; x < W - 1; x++) {
      const k = row + x;

      // Home (green): slower diffusion to keep paths crisp near the queen
      {
        const v = homeP[k];
        const lap = (homeP[k - W] + homeP[k + W] + homeP[k - 1] + homeP[k + 1] - 4 * v);
        let nv = v + (diff * 0.25) * lap;
        nv *= (1 - evap);
        homeP2[k] = nv;
      }

      // Food (red): normal diffusion
      {
        const v = foodP[k];
        const lap = (foodP[k - W] + foodP[k + W] + foodP[k - 1] + foodP[k + 1] - 4 * v);
        let nv = v + diff * lap;
        nv *= (1 - evap);
        foodP2[k] = nv;
      }

      // Avoid (blue): treat like food (you can tweak 0.25/1.0 if you want it tighter/looser)
      {
        const v = avoidP[k];
        const lap = (avoidP[k - W] + avoidP[k + W] + avoidP[k - 1] + avoidP[k + 1] - 4 * v);
        let nv = v + diff * lap;
        nv *= (1 - evap);
        avoidP2[k] = nv;
      }
    }
  }

  // Swap buffers
  homeP.set(homeP2);
  foodP.set(foodP2);
  avoidP.set(avoidP2);
}
