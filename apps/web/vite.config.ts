import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The five web endpoints of Telegram's data centres, which is all the client library uses.
const TELEGRAM = ['pluto', 'venus', 'aurora', 'vesta', 'flora'].map(
  (name) => `wss://${name}.web.telegram.org`,
);

const POLICY = [
  "default-src 'none'",
  // The library's cipher code is WebAssembly, which needs its own permission. It does not
  // allow eval of JavaScript.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${TELEGRAM.join(' ')}`,
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const contentSecurityPolicy: Plugin = {
  name: 'bestie:content-security-policy',
  // Built output only: the dev server needs inline scripts and a websocket to reload.
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
      // Ahead of every script and stylesheet, or those would load unrestricted.
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  plugins: [react(), contentSecurityPolicy],
  // The polyfill calls fetch(), and every browser we support preloads on its own.
  build: { modulePreload: { polyfill: false } },
  // Pre-bundling would separate the .wasm file from the code that asks for it by URL.
  optimizeDeps: { exclude: ['@mtcute/wasm'] },
});
