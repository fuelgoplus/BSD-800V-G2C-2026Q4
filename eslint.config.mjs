import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'public/**/*', 'node_modules/**/*', '*.js', '*.ts', 'src/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
