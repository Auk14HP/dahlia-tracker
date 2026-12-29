/*
 * Throwaway databases for tests. Each test file gets a fresh, fully migrated database of its own on the Postgres
 * server DATABASE_URL points at, so tests never see each other's data or the developer's.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { connectToDatabase, readDatabaseUrl, type Database } from './index.ts';

const runCommandAsync = promisify(execFile);

// This package's folder, where `prisma migrate deploy` finds prisma.config.ts and the migrations.
const dbPackageFolder = fileURLToPath(new URL('..', import.meta.url));

export type ThrowawayDatabase = {
	db: Database;
	// Disconnects and deletes the database.
	dropAsync: () => Promise<void>;
};

// Runs one statement against the server's own database, for creating and dropping test databases.
const runOnServerAsync = async (serverUrl: string, statement: string) => {
	const client = new pg.Client({ connectionString: serverUrl });
	await client.connect();
	try {
		await client.query(statement);
	} finally {
		await client.end();
	}
};

/*
 * Returns whether the error is Postgres refusing the connection, which locally usually means Docker's container is
 * stopped. Checks the error's shape rather than instanceof Error, which is false under Jest for errors Node creates.
 */
const isConnectionRefused = (error: unknown) =>
	typeof error === 'object' && error !== null && 'code' in error && error.code === 'ECONNREFUSED';

/*
 * Creates a new database beside the one DATABASE_URL names, applies every migration to it, and returns a client
 * for it. Call dropAsync() when the tests are done with it.
 */
export const createThrowawayDatabaseAsync = async (): Promise<ThrowawayDatabase> => {
	const serverUrl = readDatabaseUrl();
	const databaseName = `dahlia_test_${randomUUID().replaceAll('-', '')}`;
	try {
		await runOnServerAsync(serverUrl, `CREATE DATABASE "${databaseName}"`);
	} catch (error) {
		if (isConnectionRefused(error)) {
			throw new Error(
				`Postgres isn't reachable at ${new URL(serverUrl).host}, where DATABASE_URL points. Start it with \`npm run db:up\`.`,
				{ cause: error },
			);
		}
		throw error;
	}

	const databaseUrl = new URL(serverUrl);
	databaseUrl.pathname = `/${databaseName}`;
	// Both settings prisma.config.ts reads name the new database, so the migrations can't land anywhere else.
	await runCommandAsync('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], {
		cwd: dbPackageFolder,
		env: {
			...process.env,
			DATABASE_URL: databaseUrl.toString(),
			DATABASE_URL_UNPOOLED: databaseUrl.toString(),
		},
	});

	const db = connectToDatabase(databaseUrl.toString());
	const dropAsync = async () => {
		await db.$disconnect();
		await runOnServerAsync(serverUrl, `DROP DATABASE "${databaseName}" WITH (FORCE)`);
	};
	return { db, dropAsync };
};
