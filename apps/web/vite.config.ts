import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Real login will have to add its Telegram endpoints to connect-src, and nothing else.
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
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
  // The polyfill calls fetch(); with a single chunk there is nothing to preload.
  build: { modulePreload: { polyfill: false } },
});
