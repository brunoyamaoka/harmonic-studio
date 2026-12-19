import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'public/**/*', 'design/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
