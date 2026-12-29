/*
 * Runs every check a commit must pass, several at a time, and fails if any of them does. Each check's output is
 * printed in one piece when it finishes, so two checks' lines never mix, and the last line names the ones that
 * failed. Run with `npm run check`; the pre-commit hook and CI do.
 */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

// One npm command, and what to call it in the output.
type Check = {
	name: string;
	npmArguments: string[];
};

// Runs the check, prints its output once it finishes, and returns whether it passed.
const runCheckAsync = ({ name, npmArguments }: Check) =>
	new Promise<boolean>((resolve) => {
		const startTime = Date.now();
		const outputChunks: Buffer[] = [];
		const npm = spawn('npm', npmArguments, { stdio: ['ignore', 'pipe', 'pipe'] });
		npm.stdout.on('data', (chunk: Buffer) => outputChunks.push(chunk));
		npm.stderr.on('data', (chunk: Buffer) => outputChunks.push(chunk));
		npm.on('error', (error) => outputChunks.push(Buffer.from(`${error.message}\n`)));
		npm.on('close', (exitCode) => {
			const hasPassed = exitCode === 0;
			const seconds = ((Date.now() - startTime) / 1000).toFixed(1);
			console.info(`${hasPassed ? '✓' : '✗'} ${name} (${seconds}s)`);
			process.stdout.write(Buffer.concat(outputChunks));
			resolve(hasPassed);
		});
	});

// Runs the checks one after another, all of them even when one fails, and returns the names of those that failed.
const runInOrderAsync = async (checks: Check[]) => {
	const failedNames: string[] = [];
	for (const check of checks) {
		const hasPassed = await runCheckAsync(check);
		if (!hasPassed) {
			failedNames.push(check.name);
		}
	}
	return failedNames;
};

// Returns the check that runs the package.json script of that name.
const composeScriptCheck = (scriptName: string): Check => ({
	name: scriptName,
	npmArguments: ['run', '--silent', scriptName],
});

type PackageJson = {
	workspaces?: string[];
	scripts?: Record<string, string>;
};

// Returns the package.json in the folder, given from the repo root, such as packages/api.
const readPackageJsonAsync = async (folder: string) => {
	const packageJsonText = await readFile(
		new URL(`../${folder}/package.json`, import.meta.url),
		'utf8',
	);
	return JSON.parse(packageJsonText) as PackageJson;
};

// Returns one check for each workspace that has tests.
const findTestChecksAsync = async () => {
	const { workspaces = [] } = await readPackageJsonAsync('.');
	const testChecks: Check[] = [];
	for (const workspace of workspaces) {
		const { scripts } = await readPackageJsonAsync(workspace);
		if (scripts?.test) {
			testChecks.push({
				name: `test ${workspace}`,
				npmArguments: ['test', '--silent', '--workspace', workspace],
			});
		}
	}
	return testChecks;
};

const testChecks = await findTestChecksAsync();

/*
 * The checks, as lists that run at the same time. The checks within one list run in order: lint waits for
 * type-check, because type-check writes the web app's Next.js types, which lint reads.
 */
const checkLists = [
	[composeScriptCheck('codegen:check')],
	[composeScriptCheck('typecheck'), composeScriptCheck('lint')],
	[composeScriptCheck('format:check')],
	...testChecks.map((testCheck) => [testCheck]),
];

const failedNameLists = await Promise.all(checkLists.map(runInOrderAsync));
const failedNames = failedNameLists.flat();
if (failedNames.length > 0) {
	console.error(`\nFailed: ${failedNames.join(', ')}`);
	process.exitCode = 1;
}
