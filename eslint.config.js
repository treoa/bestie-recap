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
    // Old mock-up sources, not part of the app.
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
    // core only does statistics, so no network, storage or DOM access.
    files: ['packages/core/src/**'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage, 'window', 'document', 'navigator'],
      'no-console': 'error',
    },
  },
  {
    // The web app never logs. It only stores data through the files listed further down.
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
    // The app's own requests: totals for a new recap, and an encrypted copy of a recap when the
    // user asks for a link.
    files: ['apps/web/src/share/numbers.ts', 'apps/web/src/share/link.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork.filter((name) => name !== 'fetch'), ...noStorage],
    },
  },
  {
    // Saved recaps and the saved login.
    files: ['apps/web/src/saved.ts', 'apps/web/src/telegram/kept-login.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage.filter((name) => name !== 'localStorage')],
    },
  },
  {
    // Saved messages, in builds that keep them.
    files: ['apps/web/src/messages.ts'],
    rules: {
      'no-restricted-globals': ['error', ...noNetwork, ...noStorage.filter((name) => name !== 'indexedDB')],
    },
  },
  {
    // No logging on the server either.
    files: ['apps/web/worker/**'],
    rules: { 'no-console': 'error' },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
