import tseslint from 'typescript-eslint';

export default [
  {
    ignores: ['dist/**', 'dist-plugin/**', 'node_modules/**', 'vendor/**'],
  },
  ...tseslint.configs.recommended,
  {
    // Test doubles (fake imperative API, adapter mocks) legitimately use `any`;
    // production src/ stays under the strict rule.
    files: ['__tests__/**', 'plugin/pruebas/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
];