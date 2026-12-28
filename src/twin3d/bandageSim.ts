/**
 * Browser port of the backend's BandageTwin (digital_twin/bandage: wound_bed, transport,
 * transducer, electrode, electronics), advanced step by step so the 3D twin can run in
 * real time with no backend. bandageSim.test.ts pins it to a reference run of the Python
 * twin (bandageSim.fixture.json); change the physics there first, then here.
 *
 * Not ported: packet loss, electrode faults, bench mode, snapshots. Random draws come from
 * a different generator, so noisy runs match statistically, not value for value.
 */
import {
  CALIBRATION, DEFAULTS, TRACE_MAX, deltaPct, estimateCfu, logSweep, mulberry32, paramsAtCoverage, readout, spectrum,
} from './eis.ts';
import type { AssayState, EisSpectrum, TracePoint } from './types.ts';

export type DesignName = 'standard' | 'fast_response' | 'low_power';
/** [thickness um, D dry um^2/s, D wet um^2/s, wetting time s] */
export type Layer = readonly [number, number, number, number];
interface Design { label: string; area: number; sampleEveryS: number; batteryMah: number; layers: readonly Layer[] }

export const DESIGNS: Record<DesignName, Design> = {
  standard: { label: 'Standard', area: 1, sampleEveryS: 30, batteryMah: 50, layers: [[80, 30, 120, 600], [200, 20, 150, 1800]] },
  fast_response: { label: 'Fast response', area: 2, sampleEveryS: 15, batteryMah: 50, layers: [[40, 30, 120, 300], [100, 20, 150, 900]] },
  low_power: { label: 'Low power', area: 1, sampleEveryS: 300, batteryMah: 30, layers: [[80, 30, 120, 600], [200, 20, 150, 1800]] },
};

const H = 3600;
/** longest integration step, s (matches the Python run within 1.5 %, see the test) */
const MAX_STEP_S = 60;
const KD_NM = 100;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const perSecond = (fractionPerDay: number) => -Math.log(1 - fractionPerDay) / 86400;
const PROBE_LOSS = perSecond(0.03);
const ENZYME_LOSS = perSecond(0.04);

function gaussian(seed: number): () => number {
  const u = mulberry32(seed);
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const v = spare; spare = null; return v; }
    const r = Math.sqrt(-2 * Math.log(1 - u()));
    const p = 2 * Math.PI * u();
    spare = r * Math.sin(p);
    return r * Math.cos(p);
  };
}

/** Exact Ornstein-Uhlenbeck step. */
function ou(x: number, mean: number, tau: number, sd: number, dt: number, z: number): number {
  const d = Math.exp(-dt / tau);
  return mean + (x - mean) * d + z * sd * Math.sqrt(1 - d * d);
}

/** Implicit 1D diffusion from the wound face through the layers (and sensor membrane) to one electrode. */
export class Stack {
  private dx: number[] = [];
  private layerOf: number[] = [];
  readonly c: Float64Array;
  constructor(private layers: readonly Layer[], membraneUm: number, private scale: number, c0: number) {
    layers.forEach((l, k) => {
      const n = Math.max(3, Math.round(l[0] / 10));
      for (let i = 0; i < n; i++) { this.dx.push(l[0] / n); this.layerOf.push(k); }
    });
    const m = membraneUm > 0 ? Math.max(3, Math.round(membraneUm / 10)) : 0;
    for (let i = 0; i < m; i++) { this.dx.push(membraneUm / m); this.layerOf.push(-1); }
    this.c = new Float64Array(this.dx.length).fill(c0);
  }
  get atElectrode(): number { return this.c[this.c.length - 1]; }
  step(dt: number, atWound: number, wet: number[], fouling: number): void {
    const { dx, c } = this;
    const n = dx.length;
    const D = this.layerOf.map((k) => {
      if (k < 0) return this.scale * 40 * (1 - 0.6 * fouling);
      const l = this.layers[k];
      return this.scale * (l[1] + (l[2] - l[1]) * wet[k]);
    });
    const up = new Float64Array(n);
    const y = new Float64Array(n);
    const gWound = D[0] / (dx[0] / 2);
    let gl = 0;
    for (let i = 0; i < n; i++) {
      const gr = i < n - 1 ? 1 / (dx[i] / 2 / D[i] + dx[i + 1] / 2 / D[i + 1]) : 0;
      const s = dx[i] / dt;
      const m = s + gl + gr + (i ? 0 : gWound) + gl * (i ? up[i - 1] : 0);
      up[i] = -gr / m;
      y[i] = (s * c[i] + (i ? 0 : gWound * atWound) + gl * (i ? y[i - 1] : 0)) / m;
      gl = gr;
    }
    c[n - 1] = y[n - 1];
    for (let i = n - 2; i >= 0; i--) c[i] = y[i] - up[i] * c[i + 1];
  }
}

interface Effect { kind: 'virulence' | 'antibiotic'; until: number; magnitude: number }

export class BandageSim {
  t = 0;
  load = 0.03;
  inflammation = 0.03;
  moisture = 0.35;
  perfusion = 0.75;
  contact = 1;
  link = 0.95;
  /** aptamer occupancy 0..1 */
  theta: number;
  fouling = [0, 0, 0];
  private charge: number; // mAh
  /** fraction of aptamer probes / enzyme activity left; reference drift in mV */
  probe = 1;
  enzyme = 1;
  refDrift = 0;
  private flicker = [0, 0, 0];
  private wet: number[];
  private stacks: Stack[];
  private effects: Effect[] = [];
  private z: () => number;
  private units: { gain: number; offset: number }[];

  constructor(readonly design: DesignName = 'standard', seed = 7, private noise = true) {
    const { layers } = DESIGNS[design];
    this.z = gaussian(seed);
    this.charge = DESIGNS[design].batteryMah;
    const a = this.analytes();
    this.wet = layers.map(() => this.moisture);
    this.stacks = [new Stack(layers, 30, 0.3, a.marker), new Stack(layers, 30, 1, a.glucose), new Stack(layers, 0, 3, a.ph)];
    this.theta = a.marker / (a.marker + KD_NM);
    const k = noise ? 1 : 0;
    this.units = [0, 1, 2].map(() => ({ gain: 1 + 0.01 * this.z() * k, offset: 0.5 * this.z() * k }));
  }

  /** at the wound face: marker nM, glucose mM, pH, temperature C */
  analytes() {
    return {
      marker: 2 + 600 * this.load,
      glucose: 4 * (1 - 0.7 * this.load),
      ph: 7.2 + 0.9 * this.load,
      temperature: 36 + 0.5 * this.perfusion + 1.5 * this.inflammation,
    };
  }
  /** the same three analytes where the electrodes sit, after diffusion */
  atElectrodes(): number[] { return this.stacks.map((s) => s.atElectrode); }
  get batteryPct(): number { return (100 * this.charge) / DESIGNS[this.design].batteryMah; }

  infect(severity = 0.7, hours = 72): void {
    this.effects.push({ kind: 'virulence', until: this.t + hours * H, magnitude: 6 * severity });
    this.load = Math.min(1, this.load + 0.02 * severity);
  }
  antibiotic(potency = 10, hours = 48): void {
    this.effects.push({ kind: 'antibiotic', until: this.t + hours * H, magnitude: potency });
  }
  debride(): void { this.load *= 0.2; this.inflammation *= 0.7; }
  knock(severity = 0.7): void { this.contact = Math.min(this.contact, 1 - 0.3 * clamp(severity, 0, 1)); }
  active(kind: Effect['kind']): boolean { return this.effects.some((e) => e.kind === kind && e.until > this.t); }

  advance(dt: number): void {
    const end = this.t + Math.max(0, dt);
    while (this.t < end - 1e-9) {
      let stop = Math.min(end, this.t + MAX_STEP_S);
      this.effects = this.effects.filter((e) => e.until > this.t + 1e-9);
      for (const e of this.effects) stop = Math.min(stop, e.until);
      this.step(stop - this.t);
      this.t = stop;
    }
  }

  private step(dt: number): void {
    const z = this.z;
    const sd = this.noise ? 1 : 0;
    const boost = (k: Effect['kind']) => 1 + this.effects.reduce((s, e) => s + (e.kind === k ? e.magnitude : 0), 0);
    const grow = (0.06 / H) * boost('virulence');
    const clear = (0.15 / H) * boost('antibiotic');
    const f = (b: number, i: number) => [grow * b * (1 - b) - clear * (0.5 + i) * b, (b + 0.03 - i) / (6 * H)];
    const [b0, i0] = [this.load, this.inflammation];
    const k1 = f(b0, i0);
    const k2 = f(b0 + (dt / 2) * k1[0], i0 + (dt / 2) * k1[1]);
    const k3 = f(b0 + (dt / 2) * k2[0], i0 + (dt / 2) * k2[1]);
    const k4 = f(b0 + dt * k3[0], i0 + dt * k3[1]);
    this.load = clamp(b0 + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), 0, 1);
    this.inflammation = clamp(i0 + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]), 0, 1.5);
    this.moisture = clamp(ou(this.moisture, Math.min(1, 0.35 + 0.5 * this.inflammation), 2 * H, 0.01 * sd, dt, z()), 0, 1);
    this.perfusion = clamp(ou(this.perfusion, Math.max(0, 0.75 - 0.3 * this.inflammation), 3 * H, 0.01 * sd, dt, z()), 0, 1);

    const { layers, sampleEveryS } = DESIGNS[this.design];
    const a = this.analytes();
    this.wet = this.wet.map((h, i) => this.moisture + (h - this.moisture) * Math.exp(-dt / layers[i][3]));
    this.link = clamp(ou(this.link, 0.92, 3.3, 0.09 * sd, dt, z()), 0, 1);
    this.contact = 1 + (this.contact - 1) * Math.exp(-dt / 900);
    this.charge = Math.max(0, this.charge - ((0.008 + (4.8 + 1.2 * (1 + 1.5 * (1 - this.link))) / sampleEveryS) * dt) / H);

    const q10 = 2 ** ((a.temperature - 37) / 10);
    [a.marker, a.glucose, a.ph].forEach((atWound, i) => {
      this.flicker[i] = ou(this.flicker[i], 0, 120, 1, dt, z());
      const coat = (0.02 / H) * (0.3 + this.moisture) * (0.5 + this.load) * (i < 2 ? 0.7 : 1);
      this.fouling[i] = 1 - (1 - this.fouling[i]) * Math.exp(-coat * dt);
      this.stacks[i].step(dt, atWound, this.wet, this.fouling[i]);
    });
    const c = this.stacks[0].atElectrode;
    const eq = c / (c + KD_NM);
    this.theta = eq + (this.theta - eq) * Math.exp(-5e-4 * q10 * (c + KD_NM) * dt);
    this.probe *= Math.exp(-PROBE_LOSS * q10 * dt);
    this.enzyme *= Math.exp(-ENZYME_LOSS * q10 * dt);
    this.refDrift += (0.05 * dt) / H;
  }

  /** Noise-free channel readings (marker, glucose, pH), a.u. */
  ideal(): number[] {
    const { temperature } = this.analytes();
    const [, glucose, ph] = this.atElectrodes();
    const tf = 1 + 0.02 * (temperature - 37);
    const area = 1 - 0.3 * (1 - this.contact);
    return [
      100 * this.probe * (1 + 0.9 * this.theta) * (1 - 0.5 * this.fouling[0]) * tf * area,
      ((100 * this.enzyme * glucose) / (6 + glucose) / 0.4) * (1 - 0.4 * this.fouling[1]) * tf * area,
      (100 * (250 + ((59.16 * (temperature + 273.15)) / 298.15) * (1 - 0.25 * this.fouling[2]) * (ph - 7.4) + this.refDrift)) / 250,
    ];
  }

  /** What the electronics report: gain/offset error, white + flicker noise, 12-bit ADC. */
  read(): number[] {
    const nominal = [120 * DESIGNS[this.design].area, 80, 250];
    const loose = 1 + 6 * (1 - this.contact);
    const lsb = 400 / 4095;
    return this.ideal().map((v, i) => {
      const [white, pink] = i < 2 ? [0.8, 0.5] : [0.15, 0.1];
      const noise = this.noise ? ((this.z() * white + this.flicker[i] * pink) * 100 * loose) / nominal[i] : 0;
      return Math.round(clamp(v * this.units[i].gain + this.units[i].offset + noise, 0, 400) / lsb) * lsb;
    });
  }
}

/** Same rule as the backend's pathogen alert (PATHOGEN_ALERT_MIN_CFU). A healthy wound's
 * trace of marker already clears the 4.5 % detection threshold, so dRct alone must not alarm. */
export const ALERT_MIN_CFU = 1e4;
/** dRct% at which the calibration line reads ALERT_MIN_CFU */
export const ALERT_RCT_PCT = CALIBRATION.slope * Math.log10(ALERT_MIN_CFU) + CALIBRATION.intercept;

/** every varying quantity at one instant; see content/signals.ts for names and units */
export interface HistoryPoint { t: number; load: number; rctPct: number; v: Record<string, number> }
export interface LogEntry { t: number; text: string }

const FREQS = logSweep();
const BASE = DEFAULTS.params;
const BASE_SPECTRUM: EisSpectrum = spectrum(BASE, FREQS, 0);
const BASE_READOUT = readout(BASE);
const HISTORY_EVERY_S = 600;
export const HISTORY_SPAN_S = 72 * H;
/** wall seconds a sweep takes on screen when simulated time runs fast */
const MIN_SWEEP_S = 1.5;

/** Wall clock -> simulated bandage -> the AssayState the 3D scene renders. */
export class RealtimeFeed {
  sim: BandageSim;
  speed = 600;
  readings: number[];
  history: HistoryPoint[] = [];
  log: LogEntry[] = [];
  private owed = 0;
  private sweep = 0;
  private sweeps = 0;
  private rand: () => number;
  private trace: TracePoint[] = [];
  private measured!: Pick<AssayState,
    'current' | 'currentSpectrum' | 'zMag' | 'zPhase' | 'deltaZMagPct' | 'deltaRctPct' | 'deltaCdlPct' | 'detected' | 'estimatedCfuPerMl'>;

  constructor(design: DesignName = 'standard', private seed = 7) {
    this.sim = new BandageSim(design, seed);
    this.rand = gaussian(seed + 1);
    this.readings = this.sim.read();
    this.measure();
    this.record();
  }

  /** Jump ahead in simulated time, keeping the history. */
  skip(seconds: number): void { this.run(seconds); this.measure(); }

  tick(wallS: number): void {
    this.owed += Math.max(0, wallS) * this.speed;
    if (this.owed >= 1) { const s = this.owed; this.owed = 0; this.run(s); }
    this.sweep += wallS / Math.max(MIN_SWEEP_S, DESIGNS[this.sim.design].sampleEveryS / this.speed);
    if (this.sweep >= 1) { this.sweep %= 1; this.sweeps++; this.measure(); }
  }

  infect(severity: number): void { this.sim.infect(severity); this.note(`Infection started, severity ${severity.toFixed(1)}`); }
  antibiotic(): void { this.sim.antibiotic(); this.note('Antibiotic given, lasts 48 h'); }
  debride(): void { this.sim.debride(); this.note('Wound cleaned'); }
  knock(): void { this.sim.knock(); this.note('Bandage knocked loose'); }

  private note(text: string): void { this.log = [{ t: this.sim.t, text }, ...this.log].slice(0, 20); }

  private run(seconds: number): void {
    const end = this.sim.t + seconds;
    while (this.sim.t < end - 1e-6) {
      const next = (Math.floor(this.sim.t / HISTORY_EVERY_S + 1e-9) + 1) * HISTORY_EVERY_S;
      this.sim.advance(Math.min(end, next) - this.sim.t);
      if (this.sim.t >= next - 1e-6) this.record();
    }
  }

  private noisyRct(): number {
    return (deltaPct(paramsAtCoverage(BASE, this.sim.theta).rct, BASE.rct) ?? 0) + CALIBRATION.noiseSdPct * this.rand();
  }

  private record(): void {
    const { t, load } = this.sim;
    const rctPct = this.noisyRct();
    this.history = [...this.history.filter((p) => p.t >= t - HISTORY_SPAN_S), { t, load, rctPct, v: this.values(rctPct) }];
  }

  /** Everything that varies, right now. */
  values(rctPct = this.measured.deltaRctPct ?? 0): Record<string, number> {
    const { sim } = this;
    const a = sim.analytes();
    const local = sim.atElectrodes();
    const p = paramsAtCoverage(BASE, sim.theta);
    const ro = readout(p);
    const [pathogenAu, glucoseAu, phAu] = sim.read();
    return {
      load: sim.load * 100, inflammation: sim.inflammation * 100, moisture: sim.moisture * 100, perfusion: sim.perfusion * 100,
      temperature: a.temperature, marker: a.marker, glucose: a.glucose, ph: a.ph,
      markerLocal: local[0], glucoseLocal: local[1], phLocal: local[2],
      theta: sim.theta * 100, rct: BASE.rct * (1 + rctPct / 100), rctPct, cdl: p.cdl * 1e6, rs: p.rs, sigma: p.sigma,
      zmag: ro.mag, phase: ro.phase, cfu: estimateCfu(rctPct) ?? 0,
      pathogenAu, glucoseAu, phAu,
      battery: sim.batteryPct, link: sim.link * 100, contact: sim.contact * 100,
      fouling: sim.fouling[0] * 100, probe: sim.probe * 100, enzyme: sim.enzyme * 100, refDrift: sim.refDrift,
    };
  }

  /** One finished impedance sweep plus one reading of every channel. */
  private measure(): void {
    const p = paramsAtCoverage(BASE, this.sim.theta);
    const rctPct = this.noisyRct();
    const ro = readout(p);
    const cfu = estimateCfu(rctPct);
    this.readings = this.sim.read();
    this.measured = {
      current: { ...p, rct: BASE.rct * (1 + rctPct / 100) },
      currentSpectrum: spectrum(p, FREQS, DEFAULTS.noise, this.seed + this.sweeps),
      zMag: ro.mag,
      zPhase: ro.phase,
      deltaZMagPct: deltaPct(ro.mag, BASE_READOUT.mag),
      deltaRctPct: rctPct,
      deltaCdlPct: deltaPct(p.cdl, BASE.cdl),
      detected: cfu !== null && cfu >= ALERT_MIN_CFU,
      estimatedCfuPerMl: cfu,
    };
    this.trace = [...this.trace.slice(-(TRACE_MAX - 1)), { t: this.sim.t, dRctPct: rctPct, zMag: ro.mag, theta: this.sim.theta }];
  }

  getState(): AssayState {
    const { sim } = this;
    const at = Math.min(FREQS.length - 1, Math.floor(this.sweep * FREQS.length));
    return {
      phase: 'result',
      phaseProgress: 1,
      cfuPerMl: sim.theta < 1 ? (DEFAULTS.kd * sim.theta) / (1 - sim.theta) : 1e12,
      coverage: sim.theta,
      baseline: BASE,
      baselineSpectrum: BASE_SPECTRUM,
      ...this.measured,
      stale: false,
      live: {
        sweepIndex: this.sweeps,
        sweepProgress: this.sweep,
        sweepFreqHz: FREQS[FREQS.length - 1 - at],
        labTimeS: sim.t,
        monitoring: true,
        trace: this.trace,
      },
      wound: { load: sim.load, inflammation: sim.inflammation, moisture: sim.moisture },
      batteryPct: sim.batteryPct,
    };
  }
}
