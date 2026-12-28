export type Theme = 'dark' | 'light';
const KEY = 'theme';

/** Dark unless the visitor chose light before. */
export function initialTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}

/** The CSS variables and the 3D scene both follow the `dark` class on <html>. */
export function applyTheme(t: Theme): void {
  document.documentElement.classList.toggle('dark', t === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#060b0e' : '#10242e');
}

export function setTheme(t: Theme): void {
  applyTheme(t);
  try { localStorage.setItem(KEY, t); } catch { /* storage blocked: the choice lasts for this visit */ }
}
