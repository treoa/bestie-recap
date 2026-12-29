import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const noStorage = ['localStorage', 'sessionStorage', 'indexedDB'];
const noNetwork = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/dist-*/**',
    '**/test-results/**',
    '**/.wrangler/**',
    '**/playwright-report/**',
    // Archived mock-up sources, not part of the app.
    'design/**',
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // core is pure statistics: no network, no storage, no DOM.
    files: ['packages/core/src/**'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage, 'window', 'document', 'navigator'],
      'no-console': 'error',
    },
  },
  {
    // The web app never logs, and persists only through the files named further down.
    files: ['apps/web/src/**'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage],
      'no-console': 'error',
    },
  },
  {
    // The only requests the app makes of its own: the rounded totals of a new recap, and a
    // locked copy of a recap when someone asks to open it on another device.
    files: ['apps/web/src/share/numbers.ts', 'apps/web/src/share/link.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork.filter((name) => name !== 'fetch'), ...noStorage],
    },
  },
  {
    // What the app keeps on the device: finished recaps, and the login until it is ended.
    files: ['apps/web/src/saved.ts', 'apps/web/src/telegram/kept-login.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage.filter((name) => name !== 'localStorage')],
    },
  },
  {
    // The messages read, where a build keeps them.
    files: ['apps/web/src/messages.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage.filter((name) => name !== 'indexedDB')],
    },
  },
  {
    // The server side keeps no logs.
    files: ['apps/web/worker/**'],
    rules: { 'no-console': 'error' },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
