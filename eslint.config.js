import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Code and comments are written in English. Translated UI text belongs in the i18n files.
// Swedish letters are an easy tell, so comments containing them are reported.
const NON_ENGLISH = /[åäöÅÄÖ]/;

const english = {
  rules: {
    'no-swedish-strings': {
      meta: { type: 'problem', schema: [], messages: { swedish: 'User-facing text belongs in src/i18n, not in code.' } },
      create(context) {
        const check = (node, value) => {
          if (typeof value === 'string' && NON_ENGLISH.test(value)) context.report({ node, messageId: 'swedish' });
        };
        return {
          Literal: node => check(node, node.value),
          TemplateElement: node => check(node, node.value.cooked),
        };
      },
    },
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
    rules: {
      // Markup must be built with html`` (src/ui/html.js), which escapes by default.
      'no-restricted-syntax': [
        'error',
        {
          selector: "AssignmentExpression[left.property.name=/^(inner|outer)HTML$/][right.type='TemplateLiteral']",
          message: 'Use html`...` instead of a plain template literal when setting innerHTML or outerHTML.',
        },
        {
          selector: "AssignmentExpression[left.property.name=/^(inner|outer)HTML$/][right.type='BinaryExpression']",
          message: 'Do not build HTML by concatenating strings. Use html`...`.',
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: 'Use html`...` and element.insertAdjacentHTML(position, String(markup)) only through a reviewed helper.',
        },
      ],
    },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser },
  },
  {
    files: ['*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node },
  },
  {
    // The server function runs in Deno, which has the same globals as a web worker.
    files: ['supabase/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.worker },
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
  {
    // Strings in code are English or come from the translation catalogs in src/i18n.
    files: ['src/**/*.js'],
    ignores: ['src/i18n/**'],
    plugins: { english },
    rules: { 'english/no-swedish-strings': 'error' },
  },
  prettier,
];
