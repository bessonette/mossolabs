import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import storybook from 'eslint-plugin-storybook'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([
    'dist',
    'storybook-static',
    // Generated files: never hand-edited, never linted.
    'src/routeTree.gen.ts',
    'src/lib/api-client/schema.d.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // TanStack file routes export `Route` next to their (unexported) component. With
    // `autoCodeSplitting` the router plugin moves the component into its own module and handles
    // HMR itself, so the rule's advice doesn't apply here.
    files: ['src/routes/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Storybook config/decorators are not hot-reloaded app modules.
    files: ['.storybook/**/*.{ts,tsx}', 'src/**/*.stories.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  ...storybook.configs['flat/recommended'],
])
