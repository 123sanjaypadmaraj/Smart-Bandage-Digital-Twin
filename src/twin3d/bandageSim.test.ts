import { describe, expect, it } from 'vitest';
import { ALERT_RCT_PCT, BandageSim, HISTORY_SPAN_S, RealtimeFeed } from './bandageSim';
import fixture from './bandageSim.fixture.json';

const H = 3600;
const EVENTS: [number, (s: BandageSim) => void][] = [
  [12, (s) => s.infect(0.7, 72)],
  [30, (s) => s.debride()],
  [40, (s) => s.knock(0.7)],
  [48, (s) => s.antibiotic(10, 48)],
];

describe('BandageSim against the Python BandageTwin', () => {
  it.each(['standard', 'fast_response'] as const)('%s follows the reference run', (design) => {
    const sim = new BandageSim(design, 7, false);
    const due = [...EVENTS];
    for (const row of fixture[design]) {
      const h = row[0];
      while (due.length && due[0][0] <= h) {
        const [at, apply] = due.shift()!;
        sim.advance(at * H - sim.t);
        apply(sim);
      }
      sim.advance(h * H - sim.t);
      const loc = sim.atElectrodes();
      const au = sim.ideal();
      const got = [h, sim.load, sim.inflammation, sim.moisture, sim.analytes().marker, loc[0], au[0], sim.fouling[0],
        au[1], au[2], sim.contact, sim.theta, 160 * sim.theta, sim.batteryPct];
      got.forEach((v, i) => {
        // battery drain depends on the random radio link, so it only matches on average
        const tol = Math.max((fixture.columns[i] === 'battery_pct' ? 0.02 : 0.015) * Math.abs(row[i]), 1e-3);
        expect(Math.abs(v - row[i]), `${fixture.columns[i]} at ${h} h: ${v} vs ${row[i]}`).toBeLessThanOrEqual(tol);
      });
    }
  });

  it('does not depend on how time is chunked', () => {
    const run = (chunk: number) => {
      const s = new BandageSim('standard', 1, false);
      s.infect(0.8, 5);
      for (let t = 0; t < 10 * H; t += chunk) s.advance(chunk);
      return s;
    };
    const [fine, coarse] = [run(7.5), run(1800)];
    expect(fine.load).toBeCloseTo(coarse.load, 5);
    expect(fine.theta).toBeCloseTo(coarse.theta, 2);
  });
});

describe('RealtimeFeed', () => {
  const feed = (hours: number, setup?: (f: RealtimeFeed) => void) => {
    const f = new RealtimeFeed();
    setup?.(f);
    f.skip(hours * H);
    return f;
  };

  it('stays quiet on a healthy wound, alarms on infection, clears after treatment', () => {
    expect(feed(24).getState().detected).toBe(false);
    const f = feed(24, (x) => x.infect(0.7));
    expect(f.getState().detected).toBe(true);
    expect(f.getState().deltaRctPct!).toBeGreaterThan(ALERT_RCT_PCT);
    f.antibiotic();
    f.skip(24 * H);
    expect(f.getState().detected).toBe(false);
  });

  it('runs at the chosen speed, sweeps, and keeps a bounded history', () => {
    const f = new RealtimeFeed();
    f.speed = 1;
    for (let i = 0; i < 300; i++) f.tick(0.1);
    expect(f.sim.t).toBeGreaterThan(28.5);
    expect(f.sim.t).toBeLessThanOrEqual(30.1);
    f.speed = 3600;
    let sweeps = f.getState().live!.sweepIndex;
    for (let i = 0; i < 1000; i++) f.tick(0.1);
    expect(f.getState().live!.sweepIndex).toBeGreaterThan((sweeps += 50));
    expect(f.sim.t).toBeGreaterThan(99 * H);
    expect(f.history.length).toBeLessThanOrEqual(HISTORY_SPAN_S / 600 + 2);
    expect(f.history.every((p, i, a) => !i || p.t > a[i - 1].t)).toBe(true);
  });
});
