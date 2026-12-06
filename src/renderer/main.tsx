import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applySystemTheme } from './theme';
import './styles/tokens.css';
import './styles/base.css';
import './styles/controls.css';
import './styles/app.css';
import './styles/settings.css';

applySystemTheme(window.matchMedia('(prefers-color-scheme: dark)'), document.documentElement);

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
createRoot(container).render(<App />);
