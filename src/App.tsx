import { useEffect, useState } from 'react';
import { GuideTab } from './tabs/GuideTab';
import { ParametersTab } from './tabs/ParametersTab';
import type { ParamView } from './tabs/ParametersTab';
import { TwinTab } from './tabs/TwinTab';
import type { TwinMode } from './tabs/TwinTab';
import { PHYS_KEYS } from './twin3d/types';
import type { PhysKey } from './twin3d/types';
import { initialTheme, setTheme } from './theme';
import { useFeed } from './useFeed';

const TABS = [['twin', '3D bandage'], ['parameters', 'Parameters'], ['guide', 'Guide']] as const;
type Tab = (typeof TABS)[number][0];

/** The address after # is the whole navigation state, so any view can be linked: #twin/afe, #parameters/design, #guide/layers */
function read(): { tab: Tab; sub: string } {
  const [tab, sub = ''] = location.hash.slice(1).split('/');
  return { tab: TABS.some((t) => t[0] === tab) ? (tab as Tab) : 'twin', sub };
}
const asView = (s: string): ParamView => (['time', 'dose', 'design', 'all'].includes(s) ? (s as ParamView) : 'time');

export function App() {
  const [{ tab, sub }, setRoute] = useState(read);
  const [theme, setThemeState] = useState(initialTheme);
  const other = theme === 'dark' ? 'light' : 'dark';
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { if (tab === 'parameters') window.scrollTo(0, 0); }, [tab, sub]);

  const mode: TwinMode = tab === 'twin' && (sub === 'wound' || sub === 'lab') ? sub : 'parts';
  const part = tab === 'twin' && (PHYS_KEYS as readonly string[]).includes(sub) ? (sub as PhysKey) : null;
  const go = (s: string) => { location.hash = s ? `twin/${s}` : 'twin'; };
  const feed = useFeed((tab === 'twin' && mode === 'wound') || (tab === 'parameters' && asView(sub) === 'time'));

  return (
    <>
      <header className="top">
        <a className="name" href="#twin">
          <svg viewBox="0 0 32 20" aria-hidden="true"><rect x="1" y="4" width="30" height="12" rx="6" fill="#d68f1c" /><rect x="10" y="4" width="12" height="12" fill="#fff" /><circle cx="16" cy="10" r="3.2" fill="#10242e" /></svg>
          Smart Sense
        </a>
        <nav aria-label="Main">
          {TABS.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>{label}</a>)}
        </nav>
        <p>Simulation, not a medical device</p>
        <button type="button" className="theme" aria-label={`Use ${other} theme`} title={`Use ${other} theme`} onClick={() => { setTheme(other); setThemeState(other); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {theme === 'dark'
              ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
              : <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />}
          </svg>
        </button>
      </header>
      <main>
        {/* kept mounted: rebuilding the 3D scene on every visit would be slow */}
        <div hidden={tab !== 'twin'}><TwinTab feed={feed} mode={mode} part={part} setMode={(m) => go(m === 'parts' ? '' : m)} setPart={(p) => go(p ?? '')} /></div>
        {tab === 'parameters' && <ParametersTab feed={feed} view={asView(sub)} />}
        {tab === 'guide' && <GuideTab section={sub} />}
      </main>
    </>
  );
}
