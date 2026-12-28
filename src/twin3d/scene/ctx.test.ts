import { describe, expect, it } from 'vitest';
import { AssayController } from '../eis';
import { RealtimeFeed } from '../bandageSim';
import { phaseTargets } from './ctx';

describe('phaseTargets while monitoring', () => {
  it('keeps measuring after the scripted assay is over', () => {
    const c = new AssayController();
    c.start(1e5);
    for (let i = 0; i < 200; i++) c.tick(0.1);
    expect(c.getState().live!.monitoring).toBe(true);
    expect(phaseTargets(c.getState()).measuring).toBe(true);
  });

  it('keeps measuring on a backend feed, which reports no sweep frequency', () => {
    const s = new RealtimeFeed().getState();
    const t = phaseTargets({ ...s, live: { ...s.live!, sweepFreqHz: null, sweepProgress: 1 } });
    expect(t).toMatchObject({ measuring: true, sweep: 0.4 });
  });

  it('shows more free bacteria as the wound load rises', () => {
    const s = new RealtimeFeed().getState();
    const free = (load: number) => phaseTargets({ ...s, wound: { ...s.wound!, load } }).free;
    expect(free(0.03)).toBeLessThan(0.05);
    expect(free(0.4)).toBeGreaterThan(0.8);
  });
});
