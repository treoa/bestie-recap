import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { en } from './i18n/en.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');

// Framed pages can be overlaid to steal taps, and later a login code. A <meta> policy
// cannot set frame-ancestors, so refuse here before anything is drawn.
if (window.top !== window.self) {
  root.textContent = en.framed;
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
