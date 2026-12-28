import { describe, expect, it } from 'vitest';
import { characterize } from './characterize';
import type { Channel, DesignParams } from './characterize';
import fixture from './characterize.fixture.json';

describe('characterize against the Python twin', () => {
  it.each(Object.entries(fixture))('%s', (_name, ref) => {
    const got = characterize(ref.input as DesignParams);
    const near = (a: number, b: number, tol: number, what: string) =>
      expect(Math.abs(a - b) / Math.abs(b), `${what}: ${a} vs ${b}`).toBeLessThan(tol);
    near(got.batteryH, ref.batteryH, 1e-6, 'battery');
    for (const [ch, r] of Object.entries(ref.channels)) {
      const g = got.channels[ch as Channel];
      near(g.noise, r.noise, 1e-6, `${ch} noise`);
      near(g.sensitivity, r.sensitivity, 0.01, `${ch} sensitivity`);
      near(g.lod, r.lod, 0.01, `${ch} LOD`);
      near(g.wearH, r.wearH, 1e-6, `${ch} wear`);
      near(g.t90 as number, r.t90 as number, 0.02, `${ch} t90`);
    }
  });
});
