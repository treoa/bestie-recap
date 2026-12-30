import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// Telegram's five web data centre endpoints, all the library uses.
const TELEGRAM = ['pluto', 'venus', 'aurora', 'vesta', 'flora'].map(
  (name) => `wss://${name}.web.telegram.org`,
);

/** `server` is the stats server's origin if it differs from the site's, otherwise ''. */
const policy = (server: string) =>
  [
    "default-src 'none'",
    // The library's crypto is WebAssembly, which needs 'wasm-unsafe-eval'. This doesn't allow eval
    // of JavaScript.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    // Our two fonts for the screens. Cards embed their lettering as outlines.
    "font-src 'self'",
    ["connect-src 'self'", server, ...TELEGRAM].filter(Boolean).join(' '),
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

const contentSecurityPolicy = (server: string): Plugin => ({
  name: 'bestie:content-security-policy',
  // Production builds only: the dev server needs inline scripts and a websocket.
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(server) },
      // Must come before any script or stylesheet, or they'd load unrestricted.
      injectTo: 'head-prepend',
    },
  ],
});

export default defineConfig(({ mode }) => {
  const server = loadEnv(mode, process.cwd(), 'VITE_')['VITE_STATS_ORIGIN'] ?? '';
  // Inserted into the policy as is, so only a bare origin is allowed.
  if (server && new URL(server).origin !== server) {
    throw new Error('VITE_STATS_ORIGIN must be an origin, such as https://example.com');
  }
  return {
    plugins: [react(), contentSecurityPolicy(server)],
    // The polyfill uses fetch(), and supported browsers preload natively.
    build: { modulePreload: { polyfill: false } },
    // Pre-bundling would separate the .wasm from the code that loads it by URL.
    optimizeDeps: { exclude: ['@mtcute/wasm'] },
  };
});
