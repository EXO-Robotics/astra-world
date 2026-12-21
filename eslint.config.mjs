import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'

const typescript = ['src/**/*.ts', 'tools/**/*.ts', 'vite.config.ts']
const javascript = ['tests/**/*.mjs', 'tools/**/*.{mjs,cjs}', 'eslint.config.mjs']

export default [
  { ignores: ['.qa/**', '.npm-cache/**', 'dist/**', 'releases/**', 'assets/**'] },
  { ...js.configs.recommended, files: [...typescript, ...javascript] },
  ...ts.configs.recommended.map((config) => ({ ...config, files: typescript })),
  {
    files: typescript,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/switch-exhaustiveness-check': 'error' },
  },
  {
    files: javascript,
    languageOptions: { globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }] },
  },
  {
    files: ['tools/qa-*.{cjs,mjs}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        // Globals supplied to the page by the offline test harnesses.
        advance: 'readonly',
        __THREE_DEVTOOLS__: 'readonly',
        soundCheck: 'readonly',
        take: 'readonly',
        lines: 'readonly',
      },
    },
  },
]
