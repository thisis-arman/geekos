// ESLint flat config for the whole repository. Rules here are the written conventions
// in docs/05-conventions.md, enforced by the machine so reviews can focus on design.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules', '**/dist', '**/coverage', '**/.data'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      // `x != null` (null or undefined) is the one allowed loose comparison.
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-nested-ternary': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['server/**/*.ts', 'shared/**/*.ts', 'api/**/*.mjs', '*.mjs', 'client/scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
    // Server code logs through pino so every line is structured and carries a request id.
    rules: { 'no-console': 'error' },
  },
  {
    files: ['server/scripts/**/*.ts', 'client/scripts/**/*.mjs'],
    // Command-line scripts talk to a person at a terminal.
    rules: { 'no-console': 'off' },
  },
  {
    // The service worker runs in its own global scope (PLUS-02).
    files: ['client/public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
);
