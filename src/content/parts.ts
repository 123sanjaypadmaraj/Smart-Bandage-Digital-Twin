import type { PhysKey } from '../twin3d/types';

export interface PartInfo {
  group: 'Dressing' | 'Sensors' | 'Electronics';
  /** one line: what it is */
  what: string;
  /** what it does and why it matters */
  why: string;
  specs: [string, string][];
  /** what drifts or changes in use */
  varies: string;
}

/** Numbers here are the model's own (digital_twin/bandage/design.py). They are illustrative, not measured. */
export const PARTS: Record<PhysKey, PartInfo> = {
  backing: {
    group: 'Dressing',
    what: 'The clear, perforated outer film.',
    why: 'It keeps water and dirt out while the tiny holes let the skin breathe. It is drawn see-through so the electronics stay visible.',
    specs: [['Size as drawn', '9 × 3 cm'], ['Position', 'Outermost layer']],
    varies: 'Nothing in the simulation. It is a passive cover.',
  },
  adhesive: {
    group: 'Dressing',
    what: 'The skin-coloured frame that sticks to healthy skin around the wound.',
    why: 'Good contact is what makes a reading trustworthy. If an edge lifts, the signal shrinks and the noise grows. A window in the middle lets the hydrogel touch the wound.',
    specs: [['Adhesion score', '0.7 out of 1'], ['Time to re-seal after a knock', 'about 15 min'], ['Contact after a hard knock', '79 %'], ['Noise after that knock', '2.3 times higher']],
    varies: 'Skin contact drops when the bandage is knocked, then recovers.',
  },
  hydrogel: {
    group: 'Dressing',
    what: 'A soft, water-rich layer that rests on the wound.',
    why: 'It keeps the wound moist and is the first thing wound fluid passes through on its way to the sensors.',
    specs: [['Thickness', '80 µm'], ['Diffusivity, dry', '30 µm²/s'], ['Diffusivity, fully wet', '120 µm²/s'], ['Time to wet through', '10 min']],
    varies: 'It gets wetter as the wound weeps, and molecules then cross it up to 4 times faster.',
  },
  pad: {
    group: 'Dressing',
    what: 'The fibrous pad that soaks up wound fluid and carries the electrodes.',
    why: 'It is the thickest barrier between the wound and the sensors, so it sets most of the delay between a change in the wound and a change in the reading.',
    specs: [['Thickness', '200 µm'], ['Diffusivity, dry', '20 µm²/s'], ['Diffusivity, fully wet', '150 µm²/s'], ['Time to wet through', '30 min']],
    varies: 'Wetness. A dry pad delays every sensor.',
  },
  membrane: {
    group: 'Sensors',
    what: 'A thin clear film over the pathogen and glucose electrodes.',
    why: 'Proteins and cells stick to bare electrodes and blind them. The membrane slows that down, at the price of a little extra delay. The pH electrode works without one.',
    specs: [['Thickness', '30 µm'], ['Diffusivity', '40 µm²/s'], ['Fouling prevented', '30 %'], ['Slow-down when fully fouled', '60 %']],
    varies: 'Fouling builds up over days, faster in a wet, infected wound.',
  },
  we: {
    group: 'Sensors',
    what: 'The working electrode: a graphene disc that recognises bacteria. Channel CH-01.',
    why: 'Graphene conducts well and gives a large, flat surface to attach recognition molecules to. When bacteria bind, current finds it harder to cross the surface, and that change is the measurement.',
    specs: [['Sensing area', '1 mm² (drawn enlarged)'], ['Material', 'Graphene with PBASE linker and aptamers'], ['Half-full at', '100 nM marker, or 10,000 CFU/mL in the lab test'], ['Charge-transfer resistance, clean', '2,000 Ω']],
    varies: 'Resistance rises by up to 160 % as bacteria cover it. About 3 % of the aptamers are lost per day.',
  },
  surface: {
    group: 'Sensors',
    what: 'The pathogen electrode, magnified thousands of times.',
    why: 'From the bottom up: a graphene lattice, PBASE linker molecules that stack flat on it, and folded DNA strands called aptamers that grip E. coli. Bound cells act as an insulating blanket.',
    specs: [['Lattice', 'Graphene'], ['Linker', 'PBASE (1-pyrenebutanoic acid succinimidyl ester)'], ['Receptor', 'Aptamer for E. coli'], ['Shown here', 'Not to scale; bacteria are about 1–2 µm long']],
    varies: 'The share of aptamers holding a target, called coverage. Everything the impedance test reports follows from it.',
  },
  re: {
    group: 'Sensors',
    what: 'The silver/silver-chloride electrode that acts as the zero point.',
    why: 'Voltages only mean something relative to a stable reference. All the sensors share this one. If it drifts, the pH reading drifts with it.',
    specs: [['Material', 'Ag/AgCl'], ['Drift', '0.05 mV per hour'], ['Error of 0.1 pH after', 'about 5 days']],
    varies: 'Slow voltage drift over the wear time.',
  },
  ce: {
    group: 'Sensors',
    what: 'The carbon arc around the working electrode.',
    why: 'It completes the circuit. The current goes in through the working electrode and out through here, so none has to flow through the reference and disturb it.',
    specs: [['Material', 'Carbon'], ['Shape', 'Arc, open towards the traces']],
    varies: 'Nothing in the simulation.',
  },
  glucose: {
    group: 'Sensors',
    what: 'An electrode coated with an enzyme that reacts with glucose. Channel CH-02.',
    why: 'Bacteria eat glucose, so a falling level supports an infection reading from the pathogen sensor.',
    specs: [['Method', 'Oxidase enzyme, measured as current'], ['Half of maximum signal at', '6 mM'], ['Healthy wound level', '4 mM'], ['Heavily infected level', '1.2 mM']],
    varies: 'Glucose falls with infection. The enzyme loses about 4 % of its activity per day.',
  },
  ph: {
    group: 'Sensors',
    what: 'An electrode with an ion-selective film that responds to acidity. Channel CH-03.',
    why: 'Infected wounds turn alkaline. pH moves early and is the fastest signal here, because hydrogen ions are small and cross the layers quickly.',
    specs: [['Method', 'Voltage, Nernst response'], ['Slope', '59.2 mV per pH unit at 25 °C'], ['Healthy wound', 'pH 7.2'], ['Heavily infected', 'pH 8.1']],
    varies: 'pH rises with infection. The slope flattens as the film fouls.',
  },
  thermistor: {
    group: 'Sensors',
    what: 'A small bead whose resistance depends on temperature.',
    why: 'Inflamed tissue is warmer. The temperature is also needed to interpret the other channels: currents rise about 2 % per °C.',
    specs: [['Healthy wound', 'about 36.4 °C'], ['Rise at full inflammation', 'about +1.4 °C']],
    varies: 'Follows blood flow and inflammation.',
  },
  traces: {
    group: 'Sensors',
    what: 'Printed silver lines from each electrode to the circuit.',
    why: 'They carry very small signals, nanoamps and millivolts, so they are short and end on gold contact pads that do not corrode.',
    specs: [['Ink', 'Silver'], ['Contacts', 'Gold pads'], ['Typical signal', 'around 100 nA or 250 mV']],
    varies: 'Nothing in the simulation.',
  },
  pcb: {
    group: 'Electronics',
    what: 'The amber polyimide sheet that the chips sit on.',
    why: 'Polyimide bends with the body and survives soldering. Copper tracks on it connect the chips, battery and antenna.',
    specs: [['Material', 'Polyimide with copper'], ['Size as drawn', '3.5 × 2.2 cm']],
    varies: 'Nothing in the simulation.',
  },
  afe: {
    group: 'Electronics',
    what: 'The chip that drives the electrodes and measures the reply.',
    why: 'It applies a tiny 10 mV alternating voltage, sweeps it across a million-fold range of frequencies, and measures how the electrode resists. It also reads the other channels and turns everything into numbers.',
    specs: [['Sweep', '0.1 Hz to 100 kHz, 61 points'], ['Amplitude', '10 mV'], ['Resolution', '12 bits'], ['Input noise', '0.8 nA'], ['Drawn as', 'AD5941; the final part is not chosen yet']],
    varies: 'Noise rises when the bandage lifts. Each unit has a fixed gain error of around 1 %.',
  },
  mcu: {
    group: 'Electronics',
    what: 'The small computer with a Bluetooth radio.',
    why: 'It wakes up, asks for a reading, packs it into a 41-byte message, sends it and goes back to sleep. No raw data is interpreted on the bandage itself.',
    specs: [['Firmware target', 'ESP32'], ['Reads every', '30 s'], ['Asleep', '8 µA'], ['Measuring', '1.2 mA for 4 s'], ['Sending', '8 mA for 0.15 s']],
    varies: 'Radio on-time stretches when the link is weak, and that drains the battery.',
  },
  passives: {
    group: 'Electronics',
    what: 'Capacitors, resistors and a crystal.',
    why: 'They smooth the supply, set the measurement range and give the sweep an accurate clock. Phase, the delay between voltage and current, can only be measured with a steady clock.',
    specs: [['Phase read at', '100 Hz']],
    varies: 'Nothing in the simulation.',
  },
  antenna: {
    group: 'Electronics',
    what: 'A zig-zag copper track that sends the readings.',
    why: 'Folding the track fits the needed length into a corner of the board. It talks to a phone or bedside gateway.',
    specs: [['Radio', 'Bluetooth Low Energy'], ['Message', '41 bytes per channel'], ['Usual link quality', '92 %']],
    varies: 'Link quality wanders from second to second as the wearer moves.',
  },
  led: {
    group: 'Electronics',
    what: 'A light that shows the state at a glance.',
    why: 'Green means the impedance is close to the clean baseline. It turns amber and then red as the change grows.',
    specs: [['Blinks', 'While a sweep is running']],
    varies: 'Colour follows the impedance change.',
  },
  cell: {
    group: 'Electronics',
    what: 'The coin cell that powers everything.',
    why: 'Its life sets how long the bandage can stay on. Nearly all of the energy goes into measuring and sending, so reading less often is the strongest way to extend it.',
    specs: [['Voltage', '3 V'], ['Capacity used in the model', '50 mAh'], ['Average draw', '0.21 mA'], ['Life', 'about 10 days'], ['Drawn as', 'CR2032 holder']],
    varies: 'Charge falls steadily, a little faster with a weak radio link.',
  },
};

export interface TourStop {
  title: string;
  text: string;
  part: PhysKey | null;
  explode: boolean;
}
export const TOUR: TourStop[] = [
  { title: 'A bandage that measures', part: null, explode: false, text: 'It looks like an ordinary dressing, 9 cm long. The left half touches the wound and senses. The right half reads the sensors and sends the result by Bluetooth.' },
  { title: 'Taken apart', part: null, explode: true, text: 'From the bottom: an adhesive frame, a hydrogel, the absorbent pad with its electrodes, the flexible circuit, the chips, and a clear film on top.' },
  { title: 'Wound fluid gets in', part: 'hydrogel', explode: true, text: 'Fluid soaks through the hydrogel and then the pad. This journey takes minutes, and it is why no reading is instant.' },
  { title: 'Four sensors', part: 'pad', explode: true, text: 'The large disc looks for bacteria. The small red disc reads glucose, the green one reads pH, and a bead reads temperature.' },
  { title: 'Catching bacteria', part: 'surface', explode: false, text: 'Folded DNA strands on graphene grip E. coli. Bound cells block the surface, so current has a harder time getting across.' },
  { title: 'Reading the change', part: 'afe', explode: false, text: 'This chip sends a small alternating voltage at 61 frequencies and compares the reply with a clean electrode. A rise in resistance means bacteria.' },
  { title: 'Sending it', part: 'mcu', explode: false, text: 'The microcontroller packs each reading into 41 bytes, sends it over Bluetooth, and sleeps until the next one 30 seconds later.' },
  { title: 'Staying powered', part: 'cell', explode: false, text: 'At that pace the battery lasts about 10 days, longer than the sensing films, which are good for roughly 5 to 12 days.' },
];
