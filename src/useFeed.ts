import { useEffect, useMemo, useRef, useState } from 'react';
import { RealtimeFeed } from './twin3d/bandageSim';
import type { DesignName } from './twin3d/bandageSim';

const HOUR = 3600;
const REFRESH_S = 0.1;

/** Opens on a wound infected 8 hours ago, so there is already something to see. */
function opening(design: DesignName): RealtimeFeed {
  const f = new RealtimeFeed(design);
  f.skip(14 * HOUR);
  f.infect(0.7);
  f.skip(8 * HOUR);
  return f;
}

export interface Feed {
  f: RealtimeFeed;
  paused: boolean;
  speed: number;
  setPaused: (p: boolean) => void;
  setSpeed: (s: number) => void;
  /** run an action on the simulation and redraw */
  act: (fn: (f: RealtimeFeed) => void) => void;
  restart: (design: DesignName, clean: boolean) => void;
}

/** One simulated bandage on one simulated wound, shared by every tab. It only runs while `active`. */
export function useFeed(active: boolean): Feed {
  const ref = useRef<RealtimeFeed | null>(null);
  ref.current ??= opening('standard');
  const [, redraw] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(600);
  ref.current.speed = speed;

  useEffect(() => {
    if (paused || !active) return;
    let raf = 0;
    let last = 0;
    let since = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min((now - last) / 1000, 0.5) : 0;
      last = now;
      ref.current?.tick(dt);
      since += dt;
      if (since >= REFRESH_S) {
        since = 0;
        redraw((n) => n + 1);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paused, active]);

  const actions = useMemo(() => ({
    act: (fn: (f: RealtimeFeed) => void) => { fn(ref.current!); redraw((n) => n + 1); },
    restart: (design: DesignName, clean: boolean) => {
      ref.current = clean ? new RealtimeFeed(design) : opening(design);
      setPaused(false);
      redraw((n) => n + 1);
    },
  }), []);
  return { f: ref.current, paused, speed, setPaused, setSpeed, ...actions };
}

export function clock(t: number): string {
  const p = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return `Day ${Math.floor(t / 86400) + 1}, ${p((t % 86400) / HOUR)}:${p((t % HOUR) / 60)}`;
}
