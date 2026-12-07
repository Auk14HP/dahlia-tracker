import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma doesn't read .env files itself, so the repo root's .env (see .env.example) is loaded here when present.
const rootEnvFile = new URL('../../.env', import.meta.url);
if (existsSync(rootEnvFile)) {
	process.loadEnvFile(rootEnvFile);
}

export default defineConfig({
	schema: 'prisma/schema.prisma',
	migrations: { path: 'prisma/migrations' },
	/*
	 * The database `prisma migrate` changes. On Vercel, Neon's integration sets DATABASE_URL to a pooled connection
	 * and DATABASE_URL_UNPOOLED to a direct one; migrations take the direct one, because the pooler can't hold the
	 * lock Prisma takes while migrating. Elsewhere only DATABASE_URL is set: a DATABASE_URL_UNPOOLED in the root
	 * .env would send `npm run migrate` to that database instead. Generating the client needs no database, so both
	 * may be missing then; migrating needs one.
	 */
	datasource: { url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '' },
});
