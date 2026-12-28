import { useEffect, useMemo } from 'react';
import { REFERENCE_SOURCES } from '../twin3d/referenceData';
import { PRESETS, characterize } from '../twin3d/characterize';
import { effectiveLodCfu } from '../twin3d/eis';

const TOC: [string, string][] = [
  ['what', 'What it is'], ['layers', 'The layers'], ['path', 'From wound to phone'], ['sensors', 'The four sensors'],
  ['impedance', 'How impedance finds bacteria'], ['result', 'From reading to alert'], ['wound', 'The simulated wound'],
  ['ageing', 'What wears out'], ['power', 'Power and radio'], ['designs', 'Three designs compared'], ['real', 'How real this is'], ['words', 'Glossary'],
];
const STACK: [string, number, string, string][] = [
  ['Absorbent pad', 200, '#efe2c4', 'Soaks up fluid. Wets through in about 30 minutes.'],
  ['Contact hydrogel', 80, '#a9dfec', 'Rests on the wound. Wets through in about 10 minutes.'],
];
const min = (s: number | null) => (s === null ? 'over 120' : (s / 60).toFixed(s < 600 ? 1 : 0));

export function GuideTab({ section }: { section: string }) {
  useEffect(() => { if (section) document.getElementById(section)?.scrollIntoView(); else window.scrollTo(0, 0); }, [section]);
  const designs = useMemo(() => PRESETS.map((p) => ({ ...p, r: characterize(p.p) })), []);
  return (
    <div className="guide">
      <nav aria-label="Guide sections"><ol>{TOC.map(([id, t]) => <li key={id}><a href={`#guide/${id}`} aria-current={section === id || undefined}>{t}</a></li>)}</ol></nav>
      <article>
        <h1>Everything about the Smart Bandage</h1>

        <section id="what">
          <h2>What it is</h2>
          <p>The Smart Bandage is a wound dressing with sensors in it. It stays on for several days, checks the wound every 30 seconds, and warns when bacteria are building up. The aim is to notice an infection without removing the dressing.</p>
          <p>This site is its digital twin: a 3D model driven by a physics simulation of the dressing, the sensors, the electronics and the wound. It runs entirely in your browser.</p>
          <p className="callout">No physical bandage has been built or tested yet. The numbers are realistic estimates chosen for the simulation, not measurements. Nothing here is medical advice.</p>
        </section>

        <section id="layers">
          <h2>The layers</h2>
          <p>Molecules have to travel from the wound to the electrodes through this stack. Thickness is to scale.</p>
          <svg viewBox="0 0 640 330" className="figure" role="img" aria-label="Cross-section: electrode on top, then a 30 micrometre membrane, a 200 micrometre pad and an 80 micrometre hydrogel resting on the wound">
            <rect x="0" y="0" width="300" height="14" fill="#22262d" /><text x="316" y="12">Electrode</text>
            <rect x="0" y="14" width="300" height="27" fill="#cfe9f7" /><text x="316" y="33">Antifouling membrane, 30 µm</text>
            <rect x="0" y="41" width="300" height="180" fill={STACK[0][2]} /><text x="316" y="135">Absorbent pad, 200 µm</text>
            <rect x="0" y="221" width="300" height="72" fill={STACK[1][2]} /><text x="316" y="261">Contact hydrogel, 80 µm</text>
            <rect x="0" y="293" width="300" height="37" fill="#b7473f" /><text x="316" y="316">Wound</text>
          </svg>
          <ul>
            {[...STACK].reverse().map((l) => <li key={l[0]}><b>{l[0]}.</b> {l[3]}</li>)}
            <li><b>Antifouling membrane.</b> Keeps proteins off the pathogen and glucose electrodes. The pH electrode has none.</li>
            <li><b>Adhesive frame and film.</b> Hold everything in place and keep water out.</li>
          </ul>
          <p>A wet layer lets molecules through 4 to 7 times faster than a dry one. That is why the sensors are slow when the bandage is new and the wound is dry. <a href="#twin">Take it apart in 3D</a>.</p>
        </section>

        <section id="path">
          <h2>From wound to phone</h2>
          <ol className="path">
            <li><b>Bacteria grow</b> and release a marker, use up glucose and make the wound more alkaline.</li>
            <li><b>Fluid soaks in.</b> Molecules diffuse through hydrogel, pad and membrane. This takes minutes.</li>
            <li><b>The electrodes respond.</b> Each turns one substance into a small current or voltage.</li>
            <li><b>The front end measures</b> and converts the signal into a number with 12 bits.</li>
            <li><b>The microcontroller sends</b> a 41-byte Bluetooth message per channel, then sleeps.</li>
            <li><b>Software decides.</b> It filters the reading, applies the calibration and raises an alert if needed.</li>
          </ol>
        </section>

        <section id="sensors">
          <h2>The four sensors</h2>
          <div className="scroll"><table>
            <thead><tr><th scope="col">Sensor</th><th scope="col">How it works</th><th scope="col">No bacteria</th><th scope="col">Worst infection</th></tr></thead>
            <tbody>
              <tr><th scope="row">Pathogen, CH-01</th><td className="text">DNA aptamers on graphene catch the target</td><td>2 nM</td><td>602 nM</td></tr>
              <tr><th scope="row">Glucose, CH-02</th><td className="text">An enzyme turns glucose into a current</td><td>4 mM</td><td>1.2 mM</td></tr>
              <tr><th scope="row">pH, CH-03</th><td className="text">An ion-selective film gives a voltage</td><td>7.2</td><td>8.1</td></tr>
              <tr><th scope="row">Temperature</th><td className="text">A thermistor changes resistance</td><td>36.4 °C</td><td>about 37.8 °C</td></tr>
            </tbody>
          </table></div>
          <p>Any one of these can mislead. Falling glucose, for example, could be a worn-out enzyme. Several moving together make a stronger case.</p>
        </section>

        <section id="impedance">
          <h2>How impedance finds bacteria</h2>
          <p>Impedance is resistance to an alternating current. The chip applies 10 mV at 61 frequencies from 100 kHz down to 0.1 Hz. Fast signals only feel the fluid. Slow signals feel the electrode surface, and that is where bacteria sit.</p>
          <p>The result is described by a small equivalent circuit, called the modified Randles circuit:</p>
          <svg viewBox="0 0 640 170" className="figure circuit" role="img" aria-label="Circuit: Rs in series with a parallel pair, Cdl on one branch, Rct and the Warburg element on the other">
            <path d="M10 85H70M170 85H240M240 85V35H365M395 35H560V85M240 85V135H290M390 135H430M530 135H560V85H630" />
            <rect x="70" y="68" width="100" height="34" /><rect x="290" y="118" width="100" height="34" /><rect x="430" y="118" width="100" height="34" />
            <path d="M365 17V53M395 17V53" />
            <text x="120" y="90" textAnchor="middle">Rs</text><text x="340" y="140" textAnchor="middle">Rct</text><text x="480" y="140" textAnchor="middle">Zw</text><text x="410" y="27">Cdl</text>
          </svg>
          <div className="scroll"><table>
            <thead><tr><th scope="col">Element</th><th scope="col">Physical meaning</th><th scope="col">Clean</th><th scope="col">Fully covered</th></tr></thead>
            <tbody>
              <tr><th scope="row">Rs</th><td className="text">Resistance of the fluid</td><td>120 Ω</td><td>+4 %</td></tr>
              <tr><th scope="row">Rct</th><td className="text">Barrier for charge crossing the surface</td><td>2,000 Ω</td><td>+160 %</td></tr>
              <tr><th scope="row">Cdl</th><td className="text">Charge stored at the surface</td><td>2.0 µF</td><td>−35 %</td></tr>
              <tr><th scope="row">Zw (σ)</th><td className="text">Slow diffusion towards the surface</td><td>150 Ω·s⁻½</td><td>+50 %</td></tr>
            </tbody>
          </table></div>
          <p>The equations used are:</p>
          <pre>{`Z(ω)  = Rs + 1 / ( 1/(Rct + Zw) + Q·(jω)ⁿ )      n = 0.92
Zw    = σ/√ω · (1 − j)
θ     = C / (Kd + C)                             Kd = 10,000 CFU/mL
Rct   = Rct₀ · (1 + 1.6·θ)`}</pre>
          <p>θ is the share of aptamers holding a target and C is the amount of bacteria. <a href="#parameters/dose">Try it with your own amount</a>.</p>
        </section>

        <section id="result">
          <h2>From reading to alert</h2>
          <ul>
            <li><b>Compare.</b> The rise in Rct from the clean baseline is the signal. Repeated clean readings vary by 1.5 %, so a rise above 4.5 % (three times that) counts as detected.</li>
            <li><b>Convert.</b> A calibration line turns the rise into an amount: rise in % = 54.8 × log₁₀(CFU/mL) − 136.</li>
            <li><b>Alert.</b> Every wound holds some bacteria, so detection alone is not an alarm. The alert starts at an estimated 10,000 CFU/mL.</li>
          </ul>
          <p>The smallest amount the sensor can call positive is about {Math.round(effectiveLodCfu())} CFU/mL. Above about 100,000 CFU/mL the aptamers are nearly full, so the estimate is only a lower bound.</p>
        </section>

        <section id="wound">
          <h2>The simulated wound</h2>
          <p>Bacteria grow towards a limit while the immune system removes them. Inflammation follows the bacteria with a 6-hour delay, and in turn makes the wound wetter and warmer.</p>
          <pre>{`dB/dt = growth · B · (1 − B) − clearance · (0.5 + I) · B
dI/dt = (B + 0.03 − I) / 6 h`}</pre>
          <p>In a healthy wound, clearance wins. You can change the balance:</p>
          <ul>
            <li><b>Infect wound</b> multiplies growth by up to 7 for 72 hours.</li>
            <li><b>Give antibiotic</b> multiplies clearance by 11 for 48 hours.</li>
            <li><b>Clean wound</b> removes 80 % of the bacteria at once. They can grow back.</li>
            <li><b>Knock bandage</b> loosens the contact, which adds noise until it re-seals.</li>
          </ul>
        </section>

        <section id="ageing">
          <h2>What wears out</h2>
          <div className="scroll"><table>
            <thead><tr><th scope="col">Part</th><th scope="col">What happens</th><th scope="col">Useful for</th></tr></thead>
            <tbody>
              <tr><th scope="row">pH reference</th><td className="text">Drifts 0.05 mV per hour, until the error reaches 0.1 pH</td><td>5.1 days</td></tr>
              <tr><th scope="row">Glucose enzyme</th><td className="text">Loses 4 % per day, until 70 % is left</td><td>8.7 days</td></tr>
              <tr><th scope="row">Battery</th><td className="text">Runs flat at one reading every 30 s</td><td>9.8 days</td></tr>
              <tr><th scope="row">Aptamers</th><td className="text">Lose 3 % per day, until 70 % are left</td><td>11.7 days</td></tr>
            </tbody>
          </table></div>
          <p>Fouling adds to all of this. Proteins and biofilm coat the electrodes, which weakens the signal by up to half and slows molecules on their way in. It builds faster in a wet, infected wound.</p>
        </section>

        <section id="power">
          <h2>Power and radio</h2>
          <p>The bandage sleeps almost all the time. Each reading takes 4 seconds of measuring at 1.2 mA and 0.15 seconds of sending at 8 mA. Averaged over 30 seconds that is 0.21 mA, or about 10 days from 50 mAh.</p>
          <p>Each channel is sent as a fixed 41-byte message:</p>
          <div className="scroll"><table>
            <thead><tr><th scope="col">Bytes</th><th scope="col">Content</th></tr></thead>
            <tbody>
              {[['0', 'Start marker, always 0xA5'], ['1', 'Format version'], ['2 to 13', 'Bandage ID, such as SB-001'], ['14 to 25', 'Channel ID, such as CH-01'], ['26 to 29', 'Time, in seconds'], ['30 to 33', 'Raw reading'], ['34 to 37', 'Temperature'], ['38', 'Battery, 0 to 100 %'], ['39', 'Flags: which optional values are present'], ['40', 'Checksum to catch damaged messages']].map(([a, b]) => <tr key={a}><th scope="row">{a}</th><td className="text">{b}</td></tr>)}
            </tbody>
          </table></div>
        </section>

        <section id="designs">
          <h2>Three designs compared</h2>
          <p>Calculated live from the same model, on a virtual bench with fresh sensors. <a href="#parameters/design">Build your own</a>.</p>
          <div className="scroll"><table>
            <thead><tr><th scope="col">Outcome</th>{designs.map((d) => <th scope="col" key={d.id}>{d.label}</th>)}</tr></thead>
            <tbody>
              <tr><th scope="row">Pathogen response time, min</th>{designs.map((d) => <td key={d.id}>{min(d.r.channels.pathogen_marker.t90)}</td>)}</tr>
              <tr><th scope="row">Glucose response time, min</th>{designs.map((d) => <td key={d.id}>{min(d.r.channels.glucose.t90)}</td>)}</tr>
              <tr><th scope="row">pH response time, min</th>{designs.map((d) => <td key={d.id}>{min(d.r.channels.pH.t90)}</td>)}</tr>
              <tr><th scope="row">Smallest detectable marker, nM</th>{designs.map((d) => <td key={d.id}>{d.r.channels.pathogen_marker.lod.toFixed(1)}</td>)}</tr>
              <tr><th scope="row">Time between readings, s</th>{designs.map((d) => <td key={d.id}>{d.p.sampleS}</td>)}</tr>
              <tr><th scope="row">Battery life, days</th>{designs.map((d) => <td key={d.id}>{(d.r.batteryH / 24).toFixed(1)}</td>)}</tr>
            </tbody>
          </table></div>
        </section>

        <section id="real">
          <h2>How real this is</h2>
          <p>The equations are standard ones from electrochemistry and diffusion physics. The browser simulation is checked against the project’s Python model. The input numbers are typical magnitudes, not fitted to a device.</p>
          <ul>
            <li>Use it to understand the bandage and to compare designs, not to quote performance.</li>
            <li>The wound is a simple model, not a clinical one.</li>
            <li>The lab test assumes only E. coli binds. Real samples contain other things that stick.</li>
            <li>The 3D model is drawn for clarity: electrodes and traces are larger than life, and the chip markings show likely parts, not final choices.</li>
          </ul>
          <h3>Published sensors for comparison</h3>
          <p>None of these feed the model. They show what similar sensors have measured.</p>
          {REFERENCE_SOURCES.map((s) => (
            <details key={s.id}>
              <summary>{s.sensor}</summary>
              <ul>{s.facts.map((f) => <li key={f}>{f}</li>)}</ul>
              <p>{s.caveat}</p>
              <p><a href={s.url} target="_blank" rel="noreferrer">{s.citation}</a></p>
            </details>
          ))}
        </section>

        <section id="words">
          <h2>Glossary</h2>
          <dl className="glossary">
            {[
              ['Aptamer', 'A short strand of DNA that folds into a shape which grips one target, a bit like an antibody.'],
              ['a.u.', 'Arbitrary units. Here, 100 is what a fresh sensor reads at its reference level.'],
              ['CFU/mL', 'Colony-forming units per millilitre: the number of living bacteria in a millilitre of fluid.'],
              ['Coverage θ', 'The share of aptamers that hold a target.'],
              ['Diffusivity', 'How quickly a molecule spreads through a material.'],
              ['EIS', 'Electrochemical impedance spectroscopy: measuring impedance over many frequencies.'],
              ['Fouling', 'Proteins and cells building up on an electrode.'],
              ['Graphene', 'A sheet of carbon one atom thick that conducts electricity well.'],
              ['Kd', 'Dissociation constant: the amount of target at which half the aptamers are occupied. Lower means a tighter grip.'],
              ['Limit of detection', 'The smallest amount that can be told apart from noise.'],
              ['PBASE', 'A linker molecule. One end lies flat on graphene, the other holds the aptamer.'],
              ['Potentiostat', 'A circuit that holds an electrode at a set voltage and measures the current.'],
              ['Response time (t90)', 'How long a reading takes to cover 90 % of a sudden change.'],
            ].map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
          </dl>
        </section>
      </article>
    </div>
  );
}
