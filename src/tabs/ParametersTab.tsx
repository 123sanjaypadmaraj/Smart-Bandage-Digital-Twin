import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Legend, LineChart, pow10 } from '../components/LineChart';
import type { Series } from '../components/LineChart';
import { WoundControls } from '../components/WoundControls';
import { PARAM_GROUPS } from '../content/params';
import { GROUPS, SIGNALS } from '../content/signals';
import type { Signal } from '../content/signals';
import { ALERT_MIN_CFU, HISTORY_SPAN_S } from '../twin3d/bandageSim';
import type { HistoryPoint, LogEntry } from '../twin3d/bandageSim';
import { PRESETS, STANDARD, characterize, characterizeChannel, batteryLifeH, noiseAu } from '../twin3d/characterize';
import type { Channel, DesignParams } from '../twin3d/characterize';
import { DEFAULTS, coverage, deltaPct, estimateCfu, isDetected, logSweep, paramsAtCoverage, readout, spectrum } from '../twin3d/eis';
import type { Feed } from '../useFeed';

export type ParamView = 'time' | 'dose' | 'design' | 'all';
const VIEWS: [ParamView, string][] = [['time', 'Over time'], ['dose', 'With more bacteria'], ['design', 'With another design'], ['all', 'All values']];
const C = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];

export function ParametersTab({ feed, view }: { feed: Feed; view: ParamView }) {
  return (
    <div className="page">
      <div className="segments wide" role="group" aria-label="Kind of variation">
        {VIEWS.map(([id, label]) => <a key={id} href={`#parameters/${id}`} aria-current={view === id ? 'page' : undefined}>{label}</a>)}
      </div>
      {view === 'time' && <OverTime feed={feed} />}
      {view === 'dose' && <Dose />}
      {view === 'design' && <Design />}
      {view === 'all' && <AllValues history={feed.f.history} />}
    </div>
  );
}

/* ------------------------------------------------------------------ over time */
function OverTime({ feed }: { feed: Feed }) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <>
      <header className="intro">
        <h1>How every value changes over time</h1>
        <p>One bandage on one simulated wound. Infect it, treat it, and watch all {SIGNALS.length} values respond. The charts keep the last {HISTORY_SPAN_S / 3600} hours, and dashed vertical lines mark your actions.</p>
      </header>
      <div className="sticky"><WoundControls feed={feed} /></div>
      {GROUPS.map((g) => (
        <section key={g.id}>
          <h2>{g.title}</h2>
          <p className="muted">{g.intro}</p>
          <div className="grid-charts">
            {SIGNALS.filter((s) => s.group === g.id).map((s) => (
              <TimeChart key={s.key} s={s} history={feed.f.history} log={feed.f.log} hover={hover} setHover={setHover} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

const TimeChart = memo(function TimeChart({ s, history, log, hover, setHover }: {
  s: Signal; history: HistoryPoint[]; log: LogEntry[]; hover: number | null; setHover: (v: number | null) => void;
}) {
  const last = history[history.length - 1];
  const now = last.v[s.key];
  const start = history[0].t / 3600;
  const end = Math.max(last.t / 3600, start + 6);
  const series = useMemo<Series[]>(() => [{ label: s.label, color: C[0], pts: history.map((p) => [p.t / 3600, p.v[s.key]] as const) }], [history, s]);
  return (
    <figure>
      <figcaption><b>{s.label}</b><span>{now.toFixed(s.digits)} {s.unit}</span></figcaption>
      <LineChart title={`${s.label} over time, now ${now.toFixed(s.digits)} ${s.unit}`} series={series} height={132}
        x={{ min: start, max: end, fmt: (h) => `${Math.round(h)} h` }} y={{ min: s.min, max: s.max, fmt: (v) => Number(v.toFixed(Math.max(s.digits, 1))).toLocaleString('en-US') }}
        line={s.line} events={log.map((e) => ({ x: e.t / 3600, label: e.text }))} hover={hover} onHover={setHover} />
      <p>{s.note}</p>
    </figure>
  );
});

/* ----------------------------------------------------------------------- dose */
const FREQS = logSweep();
const BASE = DEFAULTS.params;
const CLEAN = spectrum(BASE, FREQS, 0);
const DOSE_X = Array.from({ length: 71 }, (_, i) => 10 ** (1 + i / 10));
const CIRCUIT = [
  { key: 'rct', label: 'Rct', name: 'Charge-transfer resistance Rct', scale: 1, unit: 'Ω', digits: 0 },
  { key: 'sigma', label: 'σ', name: 'Diffusion coefficient σ', scale: 1, unit: 'Ω·s⁻½', digits: 0 },
  { key: 'rs', label: 'Rs', name: 'Solution resistance Rs', scale: 1, unit: 'Ω', digits: 1 },
  { key: 'cdl', label: 'Cdl', name: 'Double-layer capacitance Cdl', scale: 1e6, unit: 'µF', digits: 2 },
] as const;
const DOSE_SERIES: Series[] = CIRCUIT.map((c, i) => ({
  label: c.label, color: C[i],
  pts: DOSE_X.map((x) => [x, deltaPct(paramsAtCoverage(BASE, coverage(x))[c.key], BASE[c.key]) ?? 0] as const),
}));

function Dose() {
  const [exp, setExp] = useState(5);
  const cfu = 10 ** exp;
  const theta = coverage(cfu);
  const p = paramsAtCoverage(BASE, theta);
  const spec = useMemo(() => spectrum(p, FREQS, 0), [exp]); // eslint-disable-line react-hooks/exhaustive-deps
  const rct = deltaPct(p.rct, BASE.rct) ?? 0;
  const est = estimateCfu(rct);
  const z0 = readout(BASE);
  const z = readout(p);
  const pair = (pick: (q: (typeof spec)[number]) => readonly [number, number]): Series[] => [
    { label: 'Clean', color: C[0], pts: CLEAN.map(pick) },
    { label: 'With bacteria', color: C[1], pts: spec.map(pick) },
  ];
  const nyquist = pair((q) => [q.re / 1000, -q.im / 1000]);
  const zMax = Math.ceil(Math.max(CLEAN[0].re, spec[0].re) / 1000 + 0.2);
  const rows: [string, string, string, number, string?][] = [
    ...CIRCUIT.map((c) => [`${c.name}, ${c.unit}`, (BASE[c.key] * c.scale).toFixed(c.digits), (p[c.key] * c.scale).toFixed(c.digits), deltaPct(p[c.key], BASE[c.key]) ?? 0] as [string, string, string, number]),
    ['Impedance |Z| at 100 Hz, Ω', z0.mag.toFixed(0), z.mag.toFixed(0), deltaPct(z.mag, z0.mag) ?? 0],
    ['Phase at 100 Hz, °', z0.phase.toFixed(1), z.phase.toFixed(1), z.phase - z0.phase, '°'],
  ];
  return (
    <>
      <header className="intro">
        <h1>How the electrode responds to more bacteria</h1>
        <p>Move the slider to change the amount of E. coli on the pathogen electrode.</p>
      </header>
      <div className="sticky dose">
        <label>E. coli <output>{Number(cfu.toPrecision(2)).toLocaleString('en-US')} CFU/mL</output>
          <input type="range" min={1} max={8} step={0.1} value={exp} onChange={(e) => setExp(+e.target.value)} />
        </label>
        <p>
          <b className={isDetected(rct) ? 'bad' : 'good'}>{isDetected(rct) ? 'Detected' : 'Below the detection threshold'}</b>
          {est !== null && est >= ALERT_MIN_CFU && ', high enough for an infection alert'}. {(theta * 100).toFixed(theta < 0.1 ? 1 : 0)} % of the aptamers are occupied.
        </p>
      </div>
      <div className="two">
        <table>
          <caption>Values at this level</caption>
          <thead><tr><th scope="col">Value</th><th scope="col">Clean</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td><td>{r[3] >= 0 ? '+' : '−'}{Math.abs(r[3]).toFixed(1)} {r[4] ?? '%'}</td></tr>)}</tbody>
        </table>
        <figure>
          <figcaption><b>Change of each circuit value, %</b></figcaption>
          <Legend series={DOSE_SERIES} />
          <LineChart title="Change of Rct, sigma, Rs and Cdl against bacteria" series={DOSE_SERIES} height={250} endLabels marker={cfu}
            x={{ min: 10, max: 1e8, log: true, fmt: (v) => (Math.abs(Math.log10(v) % 1) < 0.02 ? pow10(v) : Number(v.toPrecision(2)).toLocaleString('en-US')), label: 'E. coli, CFU/mL' }} y={{ min: -50, max: 175, fmt: (v) => `${Math.round(v)}` }} />
          <p>The curves flatten above about 100,000 CFU/mL because the aptamers are full. Beyond that the sensor can say “a lot” but not how much.</p>
        </figure>
      </div>
      <h2>What the sweep looks like</h2>
      <Legend series={nyquist} />
      <div className="grid-charts big">
        <figure>
          <figcaption><b>Nyquist plot, kΩ</b></figcaption>
          <LineChart title="Nyquist plot, clean and with bacteria" series={nyquist} height={260}
            x={{ min: 0, max: zMax, label: 'Real part Z′, kΩ', fmt: (v) => String(Number(v.toFixed(2))) }} y={{ min: 0, max: zMax / 2, fmt: (v) => String(Number(v.toFixed(2))) }} />
          <p>Each point is one frequency. The width of the arc is Rct, so a wider arc means more bacteria. The tail on the right is diffusion.</p>
        </figure>
        <figure>
          <figcaption><b>Impedance |Z|, Ω</b></figcaption>
          <LineChart title="Impedance against frequency" series={pair((q) => [q.freq, q.mag])} height={260} marker={100}
            x={{ min: 0.1, max: 1e5, log: true, label: 'Frequency, Hz', fmt: (v) => (v < 1 ? v.toFixed(1) : Math.abs(Math.log10(v) % 1) < 0.02 ? pow10(v) : v.toPrecision(3)) }} y={{ min: 100, max: 1e4, log: true, fmt: (v) => Math.round(v).toLocaleString('en-US') }} />
          <p>Bacteria raise the low-frequency end. At high frequency only the fluid matters and the lines meet.</p>
        </figure>
        <figure>
          <figcaption><b>Phase, °</b></figcaption>
          <LineChart title="Phase against frequency" series={pair((q) => [q.freq, q.phase])} height={260} marker={100}
            x={{ min: 0.1, max: 1e5, log: true, label: 'Frequency, Hz', fmt: (v) => (v < 1 ? v.toFixed(1) : Math.abs(Math.log10(v) % 1) < 0.02 ? pow10(v) : v.toPrecision(3)) }} y={{ min: -90, max: 0, fmt: (v) => `${Math.round(v)}` }} />
          <p>The dip is where the surface behaves most like a capacitor. The vertical line marks 100 Hz, the quick readout.</p>
        </figure>
      </div>
    </>
  );
}

/* --------------------------------------------------------------------- design */
interface Knob { key: keyof DesignParams; label: string; unit: string; min: number; max: number; step: number; effect: string }
const KNOBS: Knob[] = [
  { key: 'gelUm', label: 'Hydrogel thickness', unit: 'µm', min: 20, max: 200, step: 10, effect: 'A thicker gel is softer on the wound but every sensor answers later.' },
  { key: 'padUm', label: 'Pad thickness', unit: 'µm', min: 50, max: 400, step: 10, effect: 'A thicker pad absorbs more fluid. It is also the main cause of delay.' },
  { key: 'membraneUm', label: 'Membrane thickness', unit: 'µm', min: 0, max: 100, step: 10, effect: 'Protects against fouling at the price of some delay. Zero means no membrane.' },
  { key: 'areaMm2', label: 'Pathogen electrode area', unit: 'mm²', min: 0.25, max: 4, step: 0.25, effect: 'More area gives more current, so noise matters less and smaller amounts can be detected.' },
  { key: 'kdNm', label: 'Aptamer Kd', unit: 'nM', min: 10, max: 500, step: 10, effect: 'A lower Kd grips tighter: better at low levels, but full sooner and slower to settle.' },
  { key: 'noiseNa', label: 'Chip noise', unit: 'nA', min: 0.1, max: 3, step: 0.1, effect: 'A quieter chip lowers the smallest amount that can be detected.' },
  { key: 'adcBits', label: 'Converter resolution', unit: 'bits', min: 8, max: 16, step: 1, effect: 'Finer steps help until the chip noise is larger than one step. Past about 10 bits nothing improves.' },
  { key: 'sampleS', label: 'Time between readings', unit: 's', min: 10, max: 600, step: 10, effect: 'Reading less often is the strongest way to save battery.' },
  { key: 'batteryMah', label: 'Battery capacity', unit: 'mAh', min: 10, max: 225, step: 5, effect: 'More capacity means longer wear, but a larger and stiffer cell.' },
];
const minutes = (s: number | null) => (s === null ? 'over 2 h' : s < 90 ? `${Math.round(s)} s` : `${(s / 60).toFixed(0)} min`);
const days = (h: number) => (h < 48 ? `${h.toFixed(0)} h` : `${(h / 24).toFixed(1)} days`);

function Design() {
  const [p, setP] = useState<DesignParams>(STANDARD);
  const [focus, setFocus] = useState<Knob>(KNOBS[1]);
  const slow = useDeferredValue(p);
  const ref = useMemo(() => characterize(STANDARD), []);
  const mine = useMemo(() => characterize(slow), [slow]);
  const sweep = useMemo(() => {
    const n = 13;
    return Array.from(new Set(Array.from({ length: n }, (_, i) => {
      const v = focus.min + ((focus.max - focus.min) * i) / (n - 1);
      return Number((focus.min + Math.round((v - focus.min) / focus.step) * focus.step).toFixed(4));
    }))).map((v) => {
      const q = { ...slow, [focus.key]: v };
      const c = characterizeChannel(q, 'pathogen_marker');
      return { v, t90: (c.t90 ?? 7200) / 60, lod: c.lod, noise: noiseAu(q, 'pathogen_marker'), days: batteryLifeH(q) / 24 };
    });
  }, [slow, focus]);
  const preset = PRESETS.find((x) => KNOBS.every((k) => x.p[k.key] === p[k.key]));
  const ch = (label: string, id: Channel, unit: string, digits: number): [string, string, string][] => [
    [`${label}: response time`, minutes(ref.channels[id].t90), minutes(mine.channels[id].t90)],
    [`${label}: smallest detectable change`, `${ref.channels[id].lod.toFixed(digits)} ${unit}`, `${mine.channels[id].lod.toFixed(digits)} ${unit}`],
  ];
  const rows: [string, string, string][] = [
    ...ch('Pathogen', 'pathogen_marker', 'nM', 1), ...ch('Glucose', 'glucose', 'mM', 2), ...ch('pH', 'pH', 'pH', 3),
    ['Battery life', days(ref.batteryH), days(mine.batteryH)],
  ];
  const chart = (title: string, key: 't90' | 'lod' | 'noise' | 'days', note: string) => {
    const vals = sweep.map((s) => s[key]);
    const top = Math.max(...vals) * 1.1;
    return (
      <figure key={key}>
        <figcaption><b>{title}</b></figcaption>
        <LineChart title={`${title} against ${focus.label}`} height={180} marker={slow[focus.key]}
          series={[{ label: title, color: C[0], pts: sweep.map((s) => [s.v, s[key]] as const) }]}
          x={{ min: focus.min, max: focus.max, label: `${focus.label}, ${focus.unit}` }} y={{ min: 0, max: top, fmt: (v) => Number(v.toPrecision(3)).toLocaleString('en-US') }} />
        <p>{note}</p>
      </figure>
    );
  };
  return (
    <>
      <header className="intro">
        <h1>How the design changes the result</h1>
        <p>Every build is a trade between speed, sensitivity and battery life. Change a value to test a different bandage on a virtual bench.</p>
      </header>
      <div className="choices" role="group" aria-label="Start from">
        {PRESETS.map((x) => <button key={x.id} type="button" title={x.note} aria-pressed={preset?.id === x.id} onClick={() => setP(x.p)}>{x.label}</button>)}
      </div>
      <p className="muted">{preset ? preset.note : 'Your own design.'}</p>
      <div className="two">
        <div className="knobs">
          {KNOBS.map((k) => (
            <label key={k.key} data-focus={focus.key === k.key || undefined}>{k.label} <output>{p[k.key]} {k.unit}</output>
              <input type="range" min={k.min} max={k.max} step={k.step} value={p[k.key]} onFocus={() => setFocus(k)} onPointerDown={() => setFocus(k)}
                onChange={(e) => { setFocus(k); setP({ ...p, [k.key]: +e.target.value }); }} />
            </label>
          ))}
        </div>
        <table>
          <caption>Result on the virtual bench</caption>
          <thead><tr><th scope="col">Outcome</th><th scope="col">Standard</th><th scope="col">Yours</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} data-changed={r[1] !== r[2] || undefined}><th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody>
        </table>
      </div>
      <h2>Effect of {focus.label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</h2>
      <p>{focus.effect} The vertical line is your current value, and everything else stays as set above.</p>
      <div className="grid-charts">
        {chart('Response time, min', 't90', 'Time for the pathogen reading to cover 90 % of a sudden change.')}
        {chart('Smallest detectable amount, nM', 'lod', 'Pathogen marker level that stands clear of the noise.')}
        {chart('Reading noise, a.u.', 'noise', 'Random spread of the pathogen reading.')}
        {chart('Battery life, days', 'days', 'At a normal radio link.')}
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- all values */
function AllValues({ history }: { history: HistoryPoint[] }) {
  const [q, setQ] = useState('');
  const hit = (...t: string[]) => t.join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const live = SIGNALS.filter((s) => hit(s.label, s.note));
  const groups = PARAM_GROUPS.map((g) => ({ ...g, rows: g.rows.filter((r) => hit(g.title, r[0], r[3])) })).filter((g) => g.rows.length);
  return (
    <>
      <header className="intro">
        <h1>Every value in the model</h1>
        <p>First the values that change, with their range in the current run. Then the fixed numbers the bandage is built from.</p>
      </header>
      <label className="search">Find a value <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="battery, pH, noise" /></label>
      {live.length > 0 && (
        <div className="scroll"><table>
          <caption>Values that change</caption>
          <thead><tr><th scope="col">Value</th><th scope="col">Lowest</th><th scope="col">Now</th><th scope="col">Highest</th><th scope="col">Unit</th><th scope="col">What it means</th></tr></thead>
          <tbody>{live.map((s) => {
            const v = history.map((p) => p.v[s.key]);
            return <tr key={s.key}><th scope="row">{s.label}</th><td>{Math.min(...v).toFixed(s.digits)}</td><td>{v[v.length - 1].toFixed(s.digits)}</td><td>{Math.max(...v).toFixed(s.digits)}</td><td>{s.unit}</td><td className="text">{s.note}</td></tr>;
          })}</tbody>
        </table></div>
      )}
      {groups.map((g) => (
        <div className="scroll" key={g.title}><table className="fixed">
          <caption>{g.title}</caption>
          <thead><tr><th scope="col">Value</th><th scope="col">Setting</th><th scope="col">Unit</th><th scope="col">What it controls</th></tr></thead>
          <tbody>{g.rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td><td className="text">{r[3]}</td></tr>)}</tbody>
        </table></div>
      ))}
      {!live.length && !groups.length && <p>Nothing matches “{q}”. Try a shorter word.</p>}
    </>
  );
}
