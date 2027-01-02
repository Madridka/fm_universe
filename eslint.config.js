import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import jsdoc from 'eslint-plugin-jsdoc'
import sort from 'eslint-plugin-simple-import-sort'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

const groups = [
  ['^node:'],
  ['^@?\\w'],
  ['^@/.*\\.vue$'],
  ['^@/stores/'],
  ['^@/composables/'],
  ['^@/', '^\\.'],
  ['^@/(utils|helpers)/'],
  ['^@/(config|constants|locales)/'],
  ['^.+\\u0000$'],
  ['^\\u0000'],
]

export default defineConfig(
  globalIgnores(['dist/', '.qa/', 'coverage/', 'references/', 'public/', '**/*.generated.*']),
  js.configs.recommended,
  tseslint.configs.recommended,
  vue.configs['flat/essential'],
  {
    files: ['**/*.{js,ts,vue}'],
    plugins: { 'simple-import-sort': sort, jsdoc },
    rules: {
      'simple-import-sort/imports': ['error', { groups }],
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'func-style': ['error', 'expression'],
      'prefer-arrow-callback': 'error',
      'jsdoc/require-jsdoc': [
        'error',
        {
          require: { FunctionDeclaration: true, ArrowFunctionExpression: false },
          contexts: [
            'VariableDeclaration:has(> VariableDeclarator[id.type="Identifier"][init.type="ArrowFunctionExpression"])',
          ],
          enableFixer: false,
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['./*', '../*'], message: 'Используйте @/ для модулей src.' }] },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^\\./]',
          message: 'Для ленивых импортов используйте @/.',
        },
      ],
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: { 'no-undef': 'off' },
  },
)
