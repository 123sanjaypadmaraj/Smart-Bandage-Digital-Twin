import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans/wdth.css';
import './app.css';
import { App } from './App';
import { applyTheme, initialTheme } from './theme';

applyTheme(initialTheme());

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
