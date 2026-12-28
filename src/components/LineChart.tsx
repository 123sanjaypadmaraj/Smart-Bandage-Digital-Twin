import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

export interface Series { label: string; color: string; pts: readonly (readonly [number, number])[] }
export interface Axis { min: number; max: number; log?: boolean; label?: string; fmt?: (v: number) => string }
interface Props {
  series: Series[];
  x: Axis;
  y: Axis;
  height?: number;
  title: string;
  /** horizontal threshold */
  line?: { at: number; label: string };
  /** current setting, drawn as a vertical line */
  marker?: number;
  /** labelled instants */
  events?: { x: number; label: string }[];
  /** write series names at the line ends */
  endLabels?: boolean;
  /** shared crosshair between charts */
  hover?: number | null;
  onHover?: (x: number | null) => void;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return e >= 0 && e <= 3 ? (10 ** e).toLocaleString('en-US') : `10${e < 0 ? '⁻' : ''}${[...String(Math.abs(e))].map((d) => SUP[+d]).join('')}`;
};
const num = (v: number) => Number(v.toPrecision(4)).toLocaleString('en-US');

function ticks(a: Axis, n: number): number[] {
  if (a.log) {
    const lo = Math.ceil(Math.log10(a.min) - 1e-9);
    const hi = Math.floor(Math.log10(a.max) + 1e-9);
    const step = Math.max(1, Math.ceil((hi - lo + 1) / n));
    return Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => 10 ** (lo + i * step));
  }
  const raw = (a.max - a.min) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-12) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(a.min / step - 1e-9) * step; v <= a.max + step * 1e-6; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

export function LineChart({ series, x, y, height = 150, title, line, marker, events, endLabels, hover, onHover }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  const [own, setOwn] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => { if (el.clientWidth) setW(el.clientWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = { l: 50, r: endLabels ? 46 : 18, t: 10, b: x.label ? 36 : 22 };
  const iw = Math.max(40, w - m.l - m.r);
  const ih = height - m.t - m.b;
  const scale = (a: Axis, size: number, flip: boolean) => {
    const f = a.log ? Math.log10 : (v: number) => v;
    const lo = f(a.min);
    const span = f(a.max) - lo || 1;
    return (v: number) => {
      const u = Math.min(1, Math.max(0, (f(a.log ? Math.max(v, a.min) : v) - lo) / span));
      return (flip ? 1 - u : u) * size;
    };
  };
  const sx = scale(x, iw, false);
  const sy = scale(y, ih, true);
  const paths = useMemo(
    () => series.map((s) => s.pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('')),
    [series, x.min, x.max, y.min, y.max, iw, ih], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const at = hover === undefined ? own : hover;
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left - m.l;
    const u = Math.min(1, Math.max(0, px / iw));
    const v = x.log ? 10 ** (Math.log10(x.min) + u * Math.log10(x.max / x.min)) : x.min + u * (x.max - x.min);
    (onHover ?? setOwn)(v);
  };
  const picks = at === null ? [] : series.flatMap((s) => {
    if (!s.pts.length) return [];
    const target = sx(at);
    let best = s.pts[0];
    for (const p of s.pts) if (Math.abs(sx(p[0]) - target) < Math.abs(sx(best[0]) - target)) best = p;
    return [{ s, p: best }];
  });
  const fx = x.fmt ?? num;
  const fy = y.fmt ?? num;

  // keep end labels from overlapping
  const ends = series.map((s, i) => ({ i, y: s.pts.length ? sy(s.pts[s.pts.length - 1][1]) : 0 })).sort((a, b) => a.y - b.y);
  ends.forEach((e, k) => { if (k) e.y = Math.max(e.y, ends[k - 1].y + 14); });

  return (
    <div className="chart" ref={box}>
      <svg width={w} height={height} role="img" aria-label={title} onPointerMove={move} onPointerLeave={() => (onHover ?? setOwn)(null)}>
        <g transform={`translate(${m.l} ${m.t})`}>
          {ticks(y, ih > 130 ? 5 : 3).map((v) => (
            <g key={v} transform={`translate(0 ${sy(v)})`}>
              <line x2={iw} className="grid" />
              <text x={-7} dy="0.32em" textAnchor="end">{fy(v)}</text>
            </g>
          ))}
          {ticks(x, iw > 420 ? 7 : 4).map((v) => (
            <text key={v} x={sx(v)} y={ih + 15} textAnchor="middle">{fx(v)}</text>
          ))}
          {x.label && <text x={iw / 2} y={ih + 31} textAnchor="middle">{x.label}</text>}
          {events?.filter((e) => e.x >= x.min).map((e) => (
            <line key={`${e.x}${e.label}`} x1={sx(e.x)} x2={sx(e.x)} y2={ih} className="event"><title>{e.label}</title></line>
          ))}
          {line && (
            <g transform={`translate(0 ${sy(line.at)})`}>
              <line x2={iw} className="threshold" />
              <text x={3} y={-4} className="threshold-label">{line.label}</text>
            </g>
          )}
          {marker !== undefined && <line x1={sx(marker)} x2={sx(marker)} y2={ih} className="marker" />}
          {paths.map((d, i) => <path key={series[i].label} d={d} fill="none" stroke={series[i].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {endLabels && ends.map((e) => <text key={e.i} x={iw + 6} y={e.y} dy="0.32em">{series[e.i].label}</text>)}
          {picks.length > 0 && <line x1={sx(picks[0].p[0])} x2={sx(picks[0].p[0])} y2={ih} className="cross" />}
          {picks.map(({ s, p }) => <circle key={s.label} cx={sx(p[0])} cy={sy(p[1])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}
        </g>
      </svg>
      {picks.length > 0 && (
        <div className="tip" style={{ left: m.l + sx(picks[0].p[0]), top: 0, transform: sx(picks[0].p[0]) > iw / 2 ? 'translateX(calc(-100% - 8px))' : 'translateX(8px)' }}>
          <span>{fx(picks[0].p[0])}{x.log && x.label?.includes('Hz') ? ' Hz' : ''}</span>
          {picks.map(({ s, p }) => (
            <b key={s.label}>{series.length > 1 && <i style={{ background: s.color }} />}{series.length > 1 && `${s.label} `}{fy(p[1])}</b>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <div className="legend">
      {series.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}
    </div>
  );
}
