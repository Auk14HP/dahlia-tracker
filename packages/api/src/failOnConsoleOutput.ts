/*
 * Fails any test that calls console.error or console.warn. GraphQL Yoga reports an unexpected resolver error with
 * console.error and answers the request with a generic error, so without this check a test can pass while the real
 * problem shows only on the console. console.log and console.info calls are allowed.
 * apps/mobile/jest/failOnConsoleOutput.ts is the same check for Jest.
 */
import { afterAll, afterEach, expect } from 'vitest';

const loggedMessages: string[] = [];

// Returns the message with its %s-style placeholders filled in, as the console shows it.
const formatMessage = ([template, ...values]: unknown[]) => {
	if (typeof template !== 'string') {
		return [template, ...values].map(String).join(' ');
	}
	const unusedValues = [...values];
	const text = template.replace(/%[sdio]/g, () => String(unusedValues.shift()));
	return [text, ...unusedValues.map(String)].join(' ');
};

for (const level of ['error', 'warn'] as const) {
	const writeToConsole = console[level];
	console[level] = (...args: unknown[]) => {
		loggedMessages.push(`console.${level}: ${formatMessage(args)}`);
		writeToConsole(...args);
	};
}

const expectNothingLogged = () => {
	const messages = loggedMessages.splice(0);
	expect(messages, 'The test logged an error or a warning').toEqual([]);
};

afterEach(expectNothingLogged);
afterAll(expectNothingLogged);
