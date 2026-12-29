import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// The five web endpoints of Telegram's data centres, which is all the client library uses.
const TELEGRAM = ['pluto', 'venus', 'aurora', 'vesta', 'flora'].map(
  (name) => `wss://${name}.web.telegram.org`,
);

/** `server` is the totals server's origin when it is not the site's own, or ''. */
const policy = (server: string) =>
  [
    "default-src 'none'",
    // The library's cipher code is WebAssembly, which needs its own permission. It does not
    // allow eval of JavaScript.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    // Our own two font files, for the screens. The cards carry their lettering as outlines.
    "font-src 'self'",
    ["connect-src 'self'", server, ...TELEGRAM].filter(Boolean).join(' '),
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

const contentSecurityPolicy = (server: string): Plugin => ({
  name: 'bestie:content-security-policy',
  // Built output only: the dev server needs inline scripts and a websocket to reload.
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(server) },
      // Ahead of every script and stylesheet, or those would load unrestricted.
      injectTo: 'head-prepend',
    },
  ],
});

export default defineConfig(({ mode }) => {
  const server = loadEnv(mode, process.cwd(), 'VITE_')['VITE_STATS_ORIGIN'] ?? '';
  // It goes into the policy as written, where anything but a bare origin could widen it.
  if (server && new URL(server).origin !== server) {
    throw new Error('VITE_STATS_ORIGIN must be an origin, such as https://example.com');
  }
  return {
    plugins: [react(), contentSecurityPolicy(server)],
    // The polyfill calls fetch(), and every browser we support preloads on its own.
    build: { modulePreload: { polyfill: false } },
    // Pre-bundling would separate the .wasm file from the code that asks for it by URL.
    optimizeDeps: { exclude: ['@mtcute/wasm'] },
  };
});
