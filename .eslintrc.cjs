module.exports = {
  // Do not search for configuration in parent directories
  root: true,
  parser: '@typescript-eslint/parser',
  env: {
    browser: true,
    node: true,
    mocha: true,
  },
  parserOptions: {
    ecmaVersion: 2020,
    sourceType: 'module',
  },
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended', 'prettier'],
  plugins: ['import', 'simple-import-sort'],
  rules: {
    eqeqeq: ['error', 'always', { null: 'ignore' }],
    'object-shorthand': 'error',
    'prefer-const': ['error', { destructuring: 'all' }],
    'simple-import-sort/imports': 'error',
    // import rules
    'import/no-relative-parent-imports': 'error',
    'import/extensions': ['error', 'ignorePackages', { js: 'never', ts: 'always' }],
    'import/no-default-export': 'error',
    // typescript rules
    '@typescript-eslint/no-explicit-any': 'off',
    '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  },
};
