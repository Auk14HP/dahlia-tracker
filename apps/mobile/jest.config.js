const { existsSync } = require('node:fs');
const path = require('node:path');
const expoPreset = require('jest-expo/ios/jest-preset');

// The tests find Postgres through DATABASE_URL, read from the repo root's .env when it exists (see .env.example).
const rootEnvFile = path.join(__dirname, '../../.env');
if (existsSync(rootEnvFile)) {
	process.loadEnvFile(rootEnvFile);
}

/*
 * `npm test` runs Jest with Node's --experimental-vm-modules (package.json), because the in-process API's database
 * client, Prisma, loads its query engine with import(), which Jest otherwise refuses.
 */
/** @type {import('jest').Config} */
module.exports = {
	preset: 'jest-expo/ios',
	/*
	 * Babel compiles packages that ship only ES modules, which Jest can't load as they are: Expo's and React
	 * Native's (jest-expo's own list), Redux Toolkit's, and Better Auth's with the packages it uses, which the
	 * in-process API loads.
	 */
	transformIgnorePatterns: [
		'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|react-redux|@reduxjs/toolkit|redux|immer|reselect|better-auth|@better-auth|better-call|jose|@noble|rou3|kysely|nanostores|zod|@better-fetch)',
	],
	/*
	 * Better Auth's files end in .mjs, which jest-expo's transforms leave out, so they get the one it gives .js
	 * files. Jest adds this to the preset's own.
	 */
	transform: { '\\.mjs$': expoPreset.transform['\\.[jt]sx?$'] },
	setupFilesAfterEnv: [
		'<rootDir>/jest/failOnConsoleOutput.ts',
		'<rootDir>/jest/allowSlowScreens.ts',
	],
	// Each test file creates and migrates its own throwaway database first, which takes a few seconds.
	testTimeout: 60_000,
	restoreMocks: true,
};
