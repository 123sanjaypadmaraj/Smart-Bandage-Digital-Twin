import { ALERT_RCT_PCT } from '../twin3d/bandageSim';

export interface Signal {
  key: string;
  label: string;
  unit: string;
  group: 'wound' | 'sensor' | 'channel' | 'health';
  min: number;
  max: number;
  digits: number;
  /** what it means and why it moves */
  note: string;
  line?: { at: number; label: string };
}

export const GROUPS: { id: Signal['group']; title: string; intro: string }[] = [
  { id: 'wound', title: 'In the wound', intro: 'What is really happening under the bandage. A real device never sees these directly; the simulation knows them.' },
  { id: 'sensor', title: 'On the pathogen electrode', intro: 'The electrical properties the impedance sweep measures. They all follow from how many aptamers hold a target.' },
  { id: 'channel', title: 'What the bandage reports', intro: 'Raw channel readings with noise, in arbitrary units where 100 is the reference level of each sensor.' },
  { id: 'health', title: 'Condition of the bandage', intro: 'How the device itself ages: power, radio, contact with the skin and wear of the sensing films.' },
];

export const SIGNALS: Signal[] = [
  { key: 'load', label: 'Bacterial load', unit: '%', group: 'wound', min: 0, max: 100, digits: 0, note: 'Share of the most the wound could hold. Grows with infection, falls with antibiotics or cleaning.' },
  { key: 'inflammation', label: 'Inflammation', unit: '%', group: 'wound', min: 0, max: 100, digits: 0, note: 'The immune response. Trails the bacteria by about 6 hours.' },
  { key: 'moisture', label: 'Moisture', unit: '%', group: 'wound', min: 0, max: 100, digits: 0, note: 'Inflamed wounds weep more, which also wets the pad and speeds up the sensors.' },
  { key: 'perfusion', label: 'Blood flow', unit: '%', group: 'wound', min: 0, max: 100, digits: 0, note: 'Drops as inflammation rises.' },
  { key: 'temperature', label: 'Temperature', unit: '°C', group: 'wound', min: 35.5, max: 38.5, digits: 1, note: 'Rises with inflammation.' },
  { key: 'marker', label: 'Pathogen marker', unit: 'nM', group: 'wound', min: 0, max: 600, digits: 0, note: 'The molecule the aptamers catch. 2 nM in a clean wound, about 600 nM when full of bacteria.' },
  { key: 'glucose', label: 'Glucose', unit: 'mM', group: 'wound', min: 0, max: 5, digits: 2, note: 'Eaten by bacteria, so it falls during an infection.' },
  { key: 'ph', label: 'pH', unit: '', group: 'wound', min: 7, max: 8.2, digits: 2, note: 'Infection makes the wound more alkaline.' },

  { key: 'theta', label: 'Aptamer coverage θ', unit: '%', group: 'sensor', min: 0, max: 100, digits: 0, note: 'Share of aptamers holding a target. Drives everything below.' },
  { key: 'rctPct', label: 'Impedance change ΔRct', unit: '%', group: 'sensor', min: -5, max: 165, digits: 0, line: { at: ALERT_RCT_PCT, label: 'alert' }, note: 'Change of Rct from a clean electrode. Crossing the line raises the infection alert.' },
  { key: 'rct', label: 'Charge-transfer resistance Rct', unit: 'Ω', group: 'sensor', min: 1900, max: 5300, digits: 0, note: 'How hard it is for current to cross the surface. Rises as bacteria cover it.' },
  { key: 'cdl', label: 'Double-layer capacitance Cdl', unit: 'µF', group: 'sensor', min: 1.2, max: 2.1, digits: 2, note: 'Charge stored at the surface. Falls as the layer on it gets thicker.' },
  { key: 'sigma', label: 'Diffusion coefficient σ', unit: 'Ω·s⁻½', group: 'sensor', min: 140, max: 230, digits: 0, note: 'The Warburg term. Rises when molecules have a harder time reaching the electrode.' },
  { key: 'rs', label: 'Solution resistance Rs', unit: 'Ω', group: 'sensor', min: 119, max: 126, digits: 1, note: 'Resistance of the fluid itself. Barely moves, which makes it a useful sanity check.' },
  { key: 'zmag', label: 'Impedance |Z| at 100 Hz', unit: 'Ω', group: 'sensor', min: 700, max: 1300, digits: 0, note: 'The single number to watch when there is no time for a full sweep.' },
  { key: 'phase', label: 'Phase at 100 Hz', unit: '°', group: 'sensor', min: -75, max: -45, digits: 1, note: 'How far current runs ahead of voltage. More negative means more capacitor-like.' },

  { key: 'pathogenAu', label: 'CH-01 pathogen', unit: 'a.u.', group: 'channel', min: 70, max: 190, digits: 1, note: 'Rises with the marker, sags slowly as aptamers are lost.' },
  { key: 'glucoseAu', label: 'CH-02 glucose', unit: 'a.u.', group: 'channel', min: 20, max: 110, digits: 1, note: 'Falls with infection and as the enzyme wears out, so it must be read next to the others.' },
  { key: 'phAu', label: 'CH-03 pH', unit: 'a.u.', group: 'channel', min: 90, max: 120, digits: 1, note: 'The quietest channel and the first to react.' },
  { key: 'markerLocal', label: 'Marker at the electrode', unit: 'nM', group: 'channel', min: 0, max: 600, digits: 0, note: 'What has arrived through the layers. Lags the marker in the wound.' },

  { key: 'battery', label: 'Battery', unit: '%', group: 'health', min: 0, max: 100, digits: 0, note: 'Falls about 10 % per day in the standard design.' },
  { key: 'link', label: 'Radio link', unit: '%', group: 'health', min: 50, max: 100, digits: 0, note: 'Wanders as the wearer moves. A weak link means resending, which costs energy.' },
  { key: 'contact', label: 'Skin contact', unit: '%', group: 'health', min: 50, max: 100, digits: 0, note: 'Drops when the bandage is knocked and recovers over about an hour.' },
  { key: 'fouling', label: 'Electrode fouling', unit: '%', group: 'health', min: 0, max: 100, digits: 0, note: 'Coating on the pathogen electrode. Weakens and slows the signal.' },
  { key: 'probe', label: 'Aptamers left', unit: '%', group: 'health', min: 60, max: 100, digits: 1, note: 'About 3 % drop off per day, faster in a warm wound.' },
  { key: 'enzyme', label: 'Enzyme activity left', unit: '%', group: 'health', min: 60, max: 100, digits: 1, note: 'The glucose sensor loses about 4 % per day.' },
  { key: 'refDrift', label: 'Reference drift', unit: 'mV', group: 'health', min: 0, max: 10, digits: 2, note: 'Adds directly to the pH reading. 0.05 mV per hour.' },
];
