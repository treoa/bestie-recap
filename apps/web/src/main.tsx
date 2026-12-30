import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { en } from './i18n/en.ts';
import { forgetAllMessages, keepsMessages } from './messages.ts';
import { dropSetAside } from './saved.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');

// A framed page could be overlaid to steal taps (or a login code). CSP in a <meta> tag can't set
// frame-ancestors, so we check here before rendering.
if (window.top !== window.self) {
  root.textContent = en.framed;
} else {
  // By default React logs caught errors, which could include chat text.
  const silent = () => {};
  // If this build doesn't keep messages but an earlier one did, delete them.
  if (!keepsMessages) {
    void forgetAllMessages();
    dropSetAside();
  }
  createRoot(root, { onCaughtError: silent, onUncaughtError: silent }).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
