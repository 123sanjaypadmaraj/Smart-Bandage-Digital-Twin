/**
 * Bench characterisation of a bandage design: the browser version of
 * digital_twin/bandage/analysis.py. characterize.test.ts checks it against numbers
 * produced by the Python twin (characterize.fixture.json).
 */
import { Stack } from './bandageSim.ts';
import type { Layer } from './bandageSim.ts';

export interface DesignParams {
  gelUm: number;
  padUm: number;
  /** 0 = no membrane */
  membraneUm: number;
  /** pathogen electrode */
  areaMm2: number;
  kdNm: number;
  sampleS: number;
  batteryMah: number;
  adcBits: number;
  noiseNa: number;
}

export const STANDARD: DesignParams = {
  gelUm: 80, padUm: 200, membraneUm: 30, areaMm2: 1, kdNm: 100, sampleS: 30, batteryMah: 50, adcBits: 12, noiseNa: 0.8,
};
export const PRESETS: { id: string; label: string; note: string; p: DesignParams }[] = [
  { id: 'standard', label: 'Standard', note: 'The reference build.', p: STANDARD },
  { id: 'fast_response', label: 'Fast response', note: 'Thin layers and a larger pathogen electrode, read every 15 s.', p: { ...STANDARD, gelUm: 40, padUm: 100, areaMm2: 2, sampleS: 15 } },
  { id: 'low_power', label: 'Low power', note: 'Read every 5 min from a smaller battery.', p: { ...STANDARD, sampleS: 300, batteryMah: 30 } },
];

export type Channel = 'pathogen_marker' | 'glucose' | 'pH';
export interface ChannelResult { sensitivity: number; noise: number; lod: number; t90: number | null; wearH: number }
export interface DesignResult { batteryH: number; channels: Record<Channel, ChannelResult> }

const SETTLE_S = 1800;
const LIMIT_S = 7200;
const WET = [1, 1];
const WOUND_LOAD = 0.03;
/** unit, low solution, high solution, value on a fresh wound, diffusivity scale */
const BENCH: Record<Channel, { low: number; high: number; start: number; scale: number }> = {
  pathogen_marker: { low: 2, high: 52, start: 20, scale: 0.3 },
  glucose: { low: 4, high: 3, start: 3.916, scale: 1 },
  pH: { low: 7.2, high: 7.6, start: 7.227, scale: 3 },
};

/** One fresh sensor soaked in a standard solution at 37 C. */
class Bench {
  private stack: Stack;
  private theta: number;
  /** ageing during the test itself: coating on the electrode, and hours since it was fitted */
  private fouling = 0;
  private hours = 0;
  constructor(private p: DesignParams, private ch: Channel) {
    const b = BENCH[ch];
    const layers: Layer[] = [[p.gelUm, 30, 120, 600], [p.padUm, 20, 150, 1800]];
    this.stack = new Stack(layers, ch === 'pH' ? 0 : p.membraneUm, b.scale, b.start);
    this.theta = b.start / (b.start + p.kdNm);
  }
  hold(conc: number, seconds: number, dt: number): void {
    for (let t = 0; t < seconds - 1e-9; t += dt) this.step(conc, dt);
  }
  step(conc: number, dt: number): void {
    this.hours += dt / 3600;
    const coat = 0.02 * 1.3 * (0.5 + WOUND_LOAD) * (this.ch === 'pH' ? 1 : 0.7);
    this.fouling = 1 - (1 - this.fouling) * Math.exp((-coat * dt) / 3600);
    this.stack.step(dt, conc, WET, this.fouling);
    const c = this.stack.atElectrode;
    const eq = c / (c + this.p.kdNm);
    this.theta = eq + (this.theta - eq) * Math.exp(-5e-4 * (c + this.p.kdNm) * dt);
  }
  /** the rig starts timing with a clean electrode */
  clean(): void { this.fouling = 0; }
  /** noise-free reading, a.u. */
  get au(): number {
    const c = this.stack.atElectrode;
    if (this.ch === 'pathogen_marker') return 100 * (1 + 0.9 * this.theta) * 0.97 ** (this.hours / 24) * (1 - 0.5 * this.fouling);
    if (this.ch === 'glucose') return ((100 * c) / (6 + c) / 0.4) * 0.96 ** (this.hours / 24) * (1 - 0.4 * this.fouling);
    return (100 * (250 + ((59.16 * 310.15) / 298.15) * (1 - 0.25 * this.fouling) * (c - 7.4) + 0.05 * this.hours)) / 250;
  }
}

export function noiseAu(p: DesignParams, ch: Channel): number {
  const nominal = ch === 'pathogen_marker' ? 120 * p.areaMm2 : ch === 'glucose' ? 80 : 250;
  const [white, flicker] = ch === 'pH' ? [0.15, 0.1] : [p.noiseNa, 0.5];
  const lsb = 400 / (2 ** p.adcBits - 1);
  return Math.hypot((100 / nominal) * Math.hypot(white, flicker), lsb / Math.sqrt(12));
}

/** mean battery draw, mA, at the usual radio link quality of 0.92 */
export function averageCurrentMa(p: DesignParams, link = 0.92): number {
  return 0.008 + (1.2 * 4 + 8 * 0.15 * (1 + 1.5 * (1 - link))) / p.sampleS;
}
export const batteryLifeH = (p: DesignParams): number => p.batteryMah / averageCurrentMa(p);

const wear = (perDay: number) => (24 * Math.log(1 / 0.7)) / -Math.log(1 - perDay);
const WEAR_H: Record<Channel, number> = {
  pathogen_marker: wear(0.03),
  glucose: wear(0.04),
  pH: (0.1 * 59.16 * (310.15 / 298.15)) / 0.05,
};

export function characterizeChannel(p: DesignParams, ch: Channel): ChannelResult {
  const { low, high } = BENCH[ch];
  const a = new Bench(p, ch);
  a.hold(low, SETTLE_S, 10);
  const b = new Bench(p, ch);
  b.hold(high, SETTLE_S, 10);
  a.clean();
  b.clean();
  const from = a.au;
  const span = b.au - from;
  const sensitivity = span / (high - low);
  let t90: number | null = null;
  for (let t = 2; t <= LIMIT_S; t += 2) {
    a.step(high, 2);
    if ((a.au - from - 0.9 * span) * span >= 0) { t90 = t; break; }
  }
  const noise = noiseAu(p, ch);
  return { sensitivity, noise, lod: (3 * noise) / Math.abs(sensitivity), t90, wearH: WEAR_H[ch] };
}

export function characterize(p: DesignParams): DesignResult {
  return {
    batteryH: batteryLifeH(p),
    channels: {
      pathogen_marker: characterizeChannel(p, 'pathogen_marker'),
      glucose: characterizeChannel(p, 'glucose'),
      pH: characterizeChannel(p, 'pH'),
    },
  };
}
