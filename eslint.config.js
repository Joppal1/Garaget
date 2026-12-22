import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Code and comments are written in English. Translated UI text belongs in the i18n files.
// Swedish letters are an easy tell, so comments containing them are reported.
const NON_ENGLISH = /[åäöÅÄÖ]/;

const english = {
  rules: {
    'comments-in-english': {
      meta: { type: 'problem', schema: [], messages: { swedish: 'Write comments in English.' } },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              if (NON_ENGLISH.test(comment.value)) context.report({ loc: comment.loc, messageId: 'swedish' });
            }
          },
        };
      },
    },
  },
};

export default [
  { ignores: ['dist/', 'node_modules/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser },
  },
  {
    files: ['*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node },
  },
  {
    // Tests run in Node, and the render tests also use the fake browser DOM.
    files: ['tests/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['**/*.js'],
    plugins: { english },
    rules: { 'english/comments-in-english': 'error' },
  },
  prettier,
];
