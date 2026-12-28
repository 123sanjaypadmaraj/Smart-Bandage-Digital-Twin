import { useEffect, useMemo, useState } from 'react';
import { Scene } from '../components/Scene';
import type { Toggles } from '../components/Scene';
import { WoundControls } from '../components/WoundControls';
import { PARTS, TOUR } from '../content/parts';
import { ALERT_RCT_PCT } from '../twin3d/bandageSim';
import { CALIBRATION } from '../twin3d/eis';
import { ASSAY_PHASES, PHYS_KEYS, PHYS_LABEL } from '../twin3d/types';
import type { AssayPhase, AssayState, PartKey, PhysKey } from '../twin3d/types';
import { useAssay } from '../twin3d/useAssay';
import type { Feed } from '../useFeed';

export type TwinMode = 'parts' | 'wound' | 'lab';
const MODES: [TwinMode, string][] = [['parts', 'The parts'], ['wound', 'On a wound'], ['lab', 'Lab test']];
const GROUPS = ['Dressing', 'Sensors', 'Electronics'] as const;

const SIGNAL_NOTE: Record<PartKey, string> = {
  rs: 'Solution resistance: how well the fluid itself conducts. It barely changes.',
  rct: 'Charge-transfer resistance: how hard it is for current to cross the electrode surface. Bacteria push it up. This is the main detection signal.',
  cdl: 'Double-layer capacitance: charge stored at the surface. It falls as bacteria thicken the layer.',
  warburg: 'Warburg coefficient: how much slow diffusion holds the current back. It rises as the surface is covered.',
  zmag: 'Size of the impedance at 100 Hz, all effects combined.',
  phase: 'Delay between voltage and current at 100 Hz. It shows whether the surface acts more like a resistor or a capacitor.',
  deltaZ: 'Change of the impedance from the clean baseline. It drives the status light.',
  coverage: 'Share of aptamers holding a target.',
  battery: 'Charge left in the coin cell.',
};

const estimate = (cfu: number) => (cfu > 1e5 ? 'over 100,000' : Number(cfu.toPrecision(2)).toLocaleString('en-US'));

interface Props {
  feed: Feed;
  mode: TwinMode;
  setMode: (m: TwinMode) => void;
  part: PhysKey | null;
  setPart: (p: PhysKey | null) => void;
}

export function TwinTab({ feed, mode, setMode, part, setPart }: Props) {
  const [signal, setSignal] = useState<PartKey | null>(null);
  const [tour, setTour] = useState<number | null>(null);
  const [toggles, setToggles] = useState<Toggles>({ explode: false, xray: false, labels: true, flow: true, autoRotate: false });
  const { state: lab, controls } = useAssay();

  const live = feed.f.getState();
  // the parts view shows the bandage alone, off the skin
  const still = useMemo<AssayState>(() => ({ ...live, wound: undefined, live: undefined, phase: 'idle', deltaZMagPct: null, deltaRctPct: null, deltaCdlPct: null, detected: null }), [mode === 'parts']); // eslint-disable-line react-hooks/exhaustive-deps
  const state = mode === 'lab' ? lab : mode === 'wound' ? live : still;
  const shown = useMemo(() => (mode === 'parts' ? { ...toggles, flow: false } : toggles), [toggles, mode]);

  const go = (i: number | null) => {
    setTour(i);
    const stop = i === null ? null : TOUR[i];
    setPart(stop?.part ?? null);
    setToggles((t) => ({ ...t, explode: stop?.explode ?? false }));
  };
  useEffect(() => { if (mode !== 'parts') setTour(null); }, [mode]);
  const pick = (p: PhysKey | null) => { setTour(null); setPart(p); };

  return (
    <div className="twin">
      <Scene state={state} mode={mode === 'parts' ? 'parts' : 'signals'} part={part} onPart={pick} signal={signal} onSignal={setSignal}
        toggles={shown} setToggles={(t) => setToggles({ ...t, flow: mode === 'parts' ? toggles.flow : t.flow })} />
      <aside className="panel">
        <div className="segments" role="group" aria-label="What to show">
          {MODES.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>
          ))}
        </div>

        {mode === 'parts' && (tour !== null ? (
          <section>
            <p className="muted">Stop {tour + 1} of {TOUR.length}</p>
            <h1>{TOUR[tour].title}</h1>
            <p>{TOUR[tour].text}</p>
            <div className="row">
              <button type="button" className="btn" disabled={tour === 0} onClick={() => go(tour - 1)}>Back</button>
              {tour < TOUR.length - 1
                ? <button type="button" className="btn primary" onClick={() => go(tour + 1)}>Next</button>
                : <button type="button" className="btn primary" onClick={() => { go(null); setMode('wound'); }}>See it on a wound</button>}
              <button type="button" className="btn quiet" onClick={() => go(null)}>End tour</button>
            </div>
          </section>
        ) : part ? <PartCard part={part} onClose={() => pick(null)} /> : (
          <section>
            <h1>A bandage that watches for infection</h1>
            <p>It covers a wound like any dressing, and it also measures bacteria, glucose, pH and temperature, then sends the readings by Bluetooth.</p>
            <button type="button" className="btn primary" onClick={() => go(0)}>Take the tour</button>
          </section>
        ))}
        {mode === 'parts' && tour === null && (
          <nav aria-label="Parts of the bandage">
            {GROUPS.map((g) => (
              <div key={g} className="partlist">
                <h2>{g}</h2>
                <ul>
                  {PHYS_KEYS.filter((k) => PARTS[k].group === g).map((k) => (
                    <li key={k}><button type="button" aria-pressed={part === k} onClick={() => pick(part === k ? null : k)}>{PHYS_LABEL[k]}</button></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}

        {mode === 'wound' && (
          <>
            <section>
              <h1 className={live.detected ? 'bad' : 'good'}>{live.detected ? 'Infection alert' : 'No infection alert'}</h1>
              <p>
                {live.estimatedCfuPerMl === null ? 'No bacteria detected.' : `Estimated ${estimate(live.estimatedCfuPerMl)} CFU/mL of bacteria.`}
                {' '}The alert starts at 10,000.
              </p>
            </section>
            <WoundControls feed={feed} />
            <Readings rows={[
              ['Bacterial load', `${(feed.f.sim.load * 100).toFixed(0)} %`],
              ['Impedance change', `${(live.deltaRctPct ?? 0).toFixed(0)} %`, `alert at ${ALERT_RCT_PCT.toFixed(0)} %`],
              ['Inflammation', `${(feed.f.sim.inflammation * 100).toFixed(0)} %`],
              ['Temperature', `${feed.f.sim.analytes().temperature.toFixed(1)} °C`],
              ['Glucose', `${feed.f.sim.analytes().glucose.toFixed(1)} mM`],
              ['pH', feed.f.sim.analytes().ph.toFixed(2)],
              ['Skin contact', `${(feed.f.sim.contact * 100).toFixed(0)} %`],
              ['Battery', `${feed.f.sim.batteryPct.toFixed(0)} %`],
            ]} />
            <SignalNote signal={signal} />
            <p><a href="#parameters/time">See how every value changes over time</a></p>
          </>
        )}

        {mode === 'lab' && <LabPanel state={lab} controls={controls} signal={signal} />}
      </aside>
    </div>
  );
}

function PartCard({ part, onClose }: { part: PhysKey; onClose: () => void }) {
  const p = PARTS[part];
  return (
    <section>
      <h1>{PHYS_LABEL[part]}</h1>
      <p className="lead">{p.what}</p>
      <p>{p.why}</p>
      <Readings rows={p.specs} />
      <h2>What changes in use</h2>
      <p>{p.varies}</p>
      <button type="button" className="btn" onClick={onClose}>Show the whole bandage</button>
    </section>
  );
}

function Readings({ rows }: { rows: [string, string, string?][] }) {
  return (
    <dl className="specs">
      {rows.map(([k, v, note]) => <div key={k}><dt>{k}</dt><dd>{v}{note && <small>{note}</small>}</dd></div>)}
    </dl>
  );
}

function SignalNote({ signal }: { signal: PartKey | null }) {
  return <p className="note">{signal ? SIGNAL_NOTE[signal] : 'Select a label on the bandage to learn what that value means.'}</p>;
}

const STEPS: Record<AssayPhase, [string, string]> = {
  idle: ['Clean electrode', 'The electrode is ready, with its aptamers free.'],
  baseline: ['Measure the baseline', 'A first sweep records the impedance of the clean surface.'],
  exposure: ['Add the sample', 'A drop of fluid is placed on the electrode.'],
  binding: ['Let bacteria bind', 'E. coli in the drop settle and are caught by the aptamers. This stands for 30 minutes.'],
  measure2: ['Measure again', 'A second sweep records the changed surface.'],
  compare: ['Compare', 'Both sweeps are fitted to the same circuit, and the values are compared.'],
  result: ['Result', 'A rise in Rct above the threshold means bacteria were found.'],
};
const DOSES = [0, 1e2, 1e3, 1e4, 1e5, 1e6];

function LabPanel({ state, controls, signal }: { state: AssayState; controls: ReturnType<typeof useAssay>['controls']; signal: PartKey | null }) {
  const at = ASSAY_PHASES.indexOf(state.phase);
  return (
    <>
      <section>
        <h1>Test one drop of fluid</h1>
        <p>This is how the pathogen sensor is checked in the lab: measure, add bacteria, measure again.</p>
        <h2 id="dose">E. coli in the sample, CFU/mL</h2>
        <div className="choices" role="group" aria-labelledby="dose">
          {DOSES.map((d) => (
            <button key={d} type="button" aria-pressed={state.cfuPerMl === d} onClick={() => controls.setCfu(d)}>{d === 0 ? 'None' : d.toLocaleString('en-US')}</button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn primary" onClick={() => controls.run()}>{state.phase === 'idle' ? 'Run the test' : 'Run again'}</button>
          {controls.running && <button type="button" className="btn" onClick={controls.pause}>Pause</button>}
          {controls.paused && state.phase !== 'idle' && <button type="button" className="btn" onClick={controls.resume}>Resume</button>}
        </div>
      </section>
      <ol className="steps">
        {ASSAY_PHASES.slice(1).map((p, i) => (
          <li key={p} data-state={at === i + 1 ? 'now' : at > i + 1 ? 'done' : 'todo'} aria-current={at === i + 1 ? 'step' : undefined}>
            <button type="button" onClick={() => controls.skipTo(p)}>{STEPS[p][0]}</button>
            {at === i + 1 && <p>{STEPS[p][1]}</p>}
          </li>
        ))}
      </ol>
      {state.phase === 'result' && (
        <section aria-live="polite">
          <h2 className={state.detected ? 'bad' : 'good'}>{state.detected ? 'E. coli detected' : 'No E. coli detected'}</h2>
          <p>
            Rct changed by {(state.deltaRctPct ?? 0).toFixed(1)} %. The threshold is {CALIBRATION.thresholdPct} %.
            {state.estimatedCfuPerMl !== null && ` Estimated level: ${estimate(state.estimatedCfuPerMl)} CFU/mL.`}
          </p>
        </section>
      )}
      <SignalNote signal={signal} />
      <p><a href="#parameters/dose">See how each value depends on the dose</a></p>
    </>
  );
}
