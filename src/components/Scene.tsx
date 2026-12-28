import { useEffect, useRef, useState } from 'react';
import { createBandageScene } from '../twin3d/bandageScene';
import type { AssayState, BandageScene, PartKey, PhysKey } from '../twin3d/types';

const VIEWS = [
  ['iso', 'Angle'], ['top', 'Top'], ['front', 'Side'], ['side', 'End'], ['macro', 'Microscope'],
] as const;
export interface Toggles { explode: boolean; xray: boolean; labels: boolean; flow: boolean; autoRotate: boolean }
const TOGGLES: [keyof Toggles, string, string][] = [
  ['explode', 'Take apart', 'Separate the layers'],
  ['xray', 'See through', 'Make the covering layers translucent'],
  ['labels', 'Labels', 'Name the parts and show live values'],
  ['flow', 'Currents', 'Show signals and molecules moving'],
  ['autoRotate', 'Spin', 'Turn the bandage slowly'],
];

interface Props {
  state: AssayState;
  mode: 'signals' | 'parts';
  part: PhysKey | null;
  onPart: (p: PhysKey | null) => void;
  signal: PartKey | null;
  onSignal: (p: PartKey | null) => void;
  toggles: Toggles;
  setToggles: (t: Toggles) => void;
}

export function Scene({ state, mode, part, onPart, signal, onSignal, toggles, setToggles }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BandageScene | null>(null);
  const cb = useRef({ onPart, onSignal });
  cb.current = { onPart, onSignal };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let s: BandageScene;
    try {
      s = createBandageScene(host.current!, {
        onSelect: (p) => cb.current.onSignal(p),
        onSelectPhys: (p) => cb.current.onPart(p),
      });
    } catch (err) {
      console.error('[bandage3d]', err);
      setFailed(true);
      return;
    }
    scene.current = s;
    if (import.meta.env.DEV) (window as unknown as { bandageScene: BandageScene }).bandageScene = s;
    return () => { scene.current = null; s.dispose(); };
  }, []);

  useEffect(() => scene.current?.update(state), [state]);
  useEffect(() => scene.current?.setMode(mode), [mode]);
  useEffect(() => scene.current?.setToggles(toggles), [toggles]);
  useEffect(() => { if (mode === 'parts') scene.current?.selectPhys(part); }, [part, mode, toggles.explode]);
  useEffect(() => { if (mode === 'signals') scene.current?.select(signal); }, [signal, mode]);

  return (
    <div className="scene">
      {failed ? (
        <p className="scene-fail" role="alert">
          This browser could not start 3D graphics. Turn on hardware acceleration or try another browser. The Parameters and Guide tabs work without it.
        </p>
      ) : <div className="scene-canvas" ref={host} />}
      <div className="scene-bar">
        <div role="group" aria-label="Camera">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => scene.current?.setView(id)}>{label}</button>
          ))}
        </div>
        <div role="group" aria-label="Display">
          {TOGGLES.filter(([id]) => id !== 'flow' || mode === 'signals').map(([id, label, title]) => (
            <button key={id} type="button" title={title} aria-pressed={toggles[id]} onClick={() => setToggles({ ...toggles, [id]: !toggles[id] })}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
