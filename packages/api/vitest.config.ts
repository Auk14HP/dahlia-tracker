import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The tests find Postgres through DATABASE_URL, read from the repo root's .env when it exists (see .env.example).
const rootEnvFile = new URL('../../.env', import.meta.url);
if (existsSync(rootEnvFile)) {
	process.loadEnvFile(rootEnvFile);
}

export default defineConfig({
	/*
	 * Resolves packages with Vite's usual conditions, less the "development" one it adds in tests. The graphql
	 * package ships a separate development build under it, and GraphQL Yoga, which Node loads, gets the default one. Two copies would
	 * mean an API GraphQLError isn't Yoga's GraphQLError, so Yoga would hide its message as an unexpected error.
	 */
	ssr: { resolve: { conditions: ['module', 'node'] } },
	test: {
		setupFiles: ['src/failOnConsoleOutput.ts'],
		// Each test file creates and migrates its own throwaway database first, which takes a few seconds.
		hookTimeout: 60_000,
		// Some tests start an API of their own, with its own database, while `npm run check` runs other checks too.
		testTimeout: 30_000,
		restoreMocks: true,
	},
});
