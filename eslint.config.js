import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['desktop/web/**', 'android/build/**', 'release/**', 'dist', 'node_modules', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // Displayed numbers never use JS floats.
      // Number literals with a fraction part are banned outside lcd/ and ui/ (pixel layout).
      'no-restricted-syntax': 'off',
    },
  },
  {
    files: ['src/engine/**/*.ts', 'src/format/**/*.ts', 'src/parser/**/*.ts', 'src/apps/**/*.ts', 'src/editor/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Literal[raw=/^\\d*\\.\\d/]', message: 'Use decimal.js, not float literals, in maths code.' },
        { selector: "MemberExpression[object.name='Math']", message: 'Use decimal.js, not Math.*, in maths code.' },
      ],
    },
  },
);
