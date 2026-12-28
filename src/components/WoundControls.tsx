import { useState } from 'react';
import { clock } from '../useFeed';
import type { Feed } from '../useFeed';

const SPEEDS: [number, string][] = [[1, 'Real time'], [600, '10 min/s'], [3600, '1 h/s']];

/** Time and event controls for the simulated wound, used on the Twin and Parameters tabs. */
export function WoundControls({ feed }: { feed: Feed }) {
  const [severity, setSeverity] = useState(0.7);
  const { f, act } = feed;
  return (
    <section className="controls" aria-label="Simulation controls">
      <div className="control">
        <span className="clock">{clock(f.sim.t)}</span>
        <div className="row">
          <button type="button" className="btn" onClick={() => feed.setPaused(!feed.paused)}>{feed.paused ? 'Resume' : 'Pause'}</button>
          <button type="button" className="btn" onClick={() => act((x) => x.skip(6 * 3600))}>Skip 6 hours</button>
        </div>
        <div className="choices" role="group" aria-label="Speed">
          {SPEEDS.map(([x, label]) => (
            <button key={x} type="button" aria-pressed={feed.speed === x} onClick={() => feed.setSpeed(x)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="control">
        <label>Infection severity <output>{severity.toFixed(1)}</output>
          <input type="range" min={0.1} max={1} step={0.1} value={severity} onChange={(e) => setSeverity(+e.target.value)} />
        </label>
        <div className="row">
          <button type="button" className="btn" onClick={() => act((x) => x.infect(severity))}>Infect wound</button>
          <button type="button" className="btn" onClick={() => act((x) => x.antibiotic())}>Give antibiotic</button>
          <button type="button" className="btn" onClick={() => act((x) => x.debride())}>Clean wound</button>
          <button type="button" className="btn" onClick={() => act((x) => x.knock())}>Knock bandage</button>
          <button type="button" className="btn quiet" onClick={() => feed.restart(f.sim.design, true)}>Start with a new bandage</button>
        </div>
      </div>
    </section>
  );
}
