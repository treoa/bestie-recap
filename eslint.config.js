import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const noStorage = ['localStorage', 'sessionStorage', 'indexedDB'];
const noNetwork = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];

export default defineConfig(
  globalIgnores(['**/dist/**', '**/dist-*/**', '**/test-results/**', '**/playwright-report/**']),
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
    // The web app must never persist or log anything about a chat or a login.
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
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
