import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/*
 * Requires a function written with the async keyword to end its name in Async, whether it is a variable or a
 * declaration. A capital first letter marks a React component, or a method Next.js looks for in a route file (POST).
 */
const asyncFunctionNaming = {
	selector: ['variable', 'function'],
	modifiers: ['async'],
	format: null,
	suffix: ['Async'],
	filter: { regex: '^[A-Z]', match: false },
};

/*
 * Requires an object's or a class's method written with the async keyword to end its name in Async, except the
 * options whose names a library reads.
 */
const asyncMethodNaming = {
	selector: ['objectLiteralMethod', 'classMethod'],
	modifiers: ['async'],
	format: null,
	suffix: ['Async'],
	filter: { regex: '^(before|context|fetch|onQueryStarted|sendVerificationOTP)$', match: false },
};

// Adapted from CribbageTournament's: the same house rules, without the rules about its Tournament core.
export default defineConfig([
	globalIgnores([
		'**/.next',
		'**/.expo',
		'**/next-env.d.ts',
		// Written by `npm run codegen` and `prisma generate`.
		'**/generated',
		'**/generated.ts',
		'test-results',
		'playwright-report',
	]),
	{
		files: ['**/*.{ts,tsx}'],
		extends: [
			js.configs.recommended,
			tseslint.configs.recommended,
			reactHooks.configs.flat.recommended,
		],
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
			/*
			 * Type information, so rules such as no-deprecated can see what a name refers to. The project
			 * service finds each file's tsconfig as an editor does, so a file an editor would leave without its
			 * types fails lint.
			 */
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	// Prettier owns formatting, so its config switches off ESLint's formatting rules.
	prettier,
	/*
	 * House rules, after Prettier's config so they stay on. None of them fight Prettier:
	 * it keeps braced bodies on their own line and leaves comment style alone.
	 */
	{
		files: ['**/*.{ts,tsx}'],
		plugins: { '@stylistic': stylistic },
		rules: {
			curly: ['error', 'all'],
			'func-style': ['error', 'expression'],
			'prefer-arrow-callback': 'error',
			'@stylistic/multiline-comment-style': ['error', 'starred-block'],
			'@typescript-eslint/no-deprecated': 'error',
			'@typescript-eslint/no-floating-promises': 'error',
			/*
			 * Requires async functions and methods to end their names in Async. This rule sees only a function written
			 * with the async keyword and given its name directly. Any other function that returns a promise is left to
			 * review (CODING_STANDARDS.md, Naming).
			 */
			'@typescript-eslint/naming-convention': [
				'error',
				asyncFunctionNaming,
				asyncMethodNaming,
			],
			'no-restricted-syntax': [
				'error',
				/*
				 * A call inside a call's arguments, inside another call's arguments. A callback's body starts
				 * afresh, so iterating nested arrays is fine. A call made on a call's result, such as
				 * within(...).getByRole(...), slips past: CODING_STANDARDS.md covers it at review.
				 */
				{
					selector:
						':matches(CallExpression, NewExpression) > :matches(CallExpression, NewExpression).arguments > :matches(CallExpression, NewExpression).arguments',
					message:
						'Name the inner result first: a call nests at most one level inside another call’s arguments (CODING_STANDARDS.md, Readability).',
				},
				// Playwright reads a timeout of 0 as no limit, so a wait that was meant to look once hangs instead.
				{
					selector: "Property[key.name='timeout'][value.value=0]",
					message:
						'Playwright waits forever on timeout: 0. To look once, read the state directly, as `await locator.isVisible()` does.',
				},
				/*
				 * Refuses a variable worked out as something times 1000, such as 15 * 60 * 1000, unless its name
				 * ends in Milliseconds, so nobody takes it for seconds. It sees only a multiplication that ends in
				 * 1000 and is the variable's whole value: 1000 * 60, 10_000 and object fields are left to review.
				 */
				{
					selector:
						"VariableDeclarator[id.name!=/[mM]illiseconds$/] > BinaryExpression[operator='*'][right.value=1000]",
					message:
						'Say the unit in the name: end it in Milliseconds, as in fifteenMinutesInMilliseconds.',
				},
				{
					selector:
						'VariableDeclarator[id.name=/^render[A-Z]/] > ArrowFunctionExpression',
					message: 'Make this its own component instead of a renderX helper.',
				},
				// A row that works anything out, such as its own callbacks, is a component, not a map body.
				{
					selector:
						"JSXExpressionContainer > CallExpression[callee.property.name='map'] > ArrowFunctionExpression > BlockStatement",
					message:
						'Make each item its own component: a JSX map callback returns that component directly.',
				},
			],
		},
	},
	{
		/*
		 * GraphQL reads the resolvers' names, which are the schema's fields, so methods in this file may have any name.
		 * Async functions held in variables, and async function declarations, are still checked.
		 */
		files: ['packages/api/src/resolvers.ts'],
		rules: {
			'@typescript-eslint/naming-convention': ['error', asyncFunctionNaming],
		},
	},
]);
