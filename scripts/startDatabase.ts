/*
 * Starts the local Postgres database in Docker and waits until it's ready. On a Mac it opens Docker Desktop first
 * when Docker isn't running. Run with `npm run db:up`.
 */
import { spawnSync } from 'node:child_process';
import { setTimeout as waitAsync } from 'node:timers/promises';

// How long Docker Desktop gets to start, in seconds. It usually takes well under a minute.
const dockerStartLimitSeconds = 120;

// How long to wait before asking again whether Docker has started.
const retryDelayMilliseconds = 1000;

/*
 * How long Docker gets to say whether it's running. A stuck Docker Desktop accepts the question and never answers,
 * which would otherwise hold this script up for good.
 */
const dockerAnswerLimitMilliseconds = 5000;

// Returns whether Docker is running, which it is once `docker info` can reach it.
const isDockerRunning = () => {
	const dockerInfo = spawnSync('docker', ['info'], {
		stdio: 'ignore',
		timeout: dockerAnswerLimitMilliseconds,
		killSignal: 'SIGKILL',
	});
	return dockerInfo.status === 0;
};

// Opens Docker Desktop behind the other windows and waits until Docker is running.
const startDockerDesktopAsync = async () => {
	console.info('Docker isn’t running. Opening Docker Desktop…');
	const opening = spawnSync('open', ['--background', '-a', 'Docker'], { stdio: 'inherit' });
	if (opening.status !== 0) {
		throw new Error('Docker Desktop couldn’t be opened. Is it installed? See README.md.');
	}
	const deadline = Date.now() + dockerStartLimitSeconds * 1000;
	while (!isDockerRunning()) {
		if (Date.now() > deadline) {
			throw new Error(
				`Docker Desktop hadn’t started after ${dockerStartLimitSeconds} seconds. Look at its window: it may be asking something.`,
			);
		}
		await waitAsync(retryDelayMilliseconds);
	}
};

const startDatabaseAsync = async () => {
	if (!isDockerRunning()) {
		if (process.platform !== 'darwin') {
			throw new Error('Docker isn’t running. Start it, then run `npm run db:up` again.');
		}
		await startDockerDesktopAsync();
	}
	const composeUp = spawnSync('docker', ['compose', 'up', '--detach', '--wait'], {
		stdio: 'inherit',
	});
	process.exitCode = composeUp.status ?? 1;
};

try {
	await startDatabaseAsync();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
