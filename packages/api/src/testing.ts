/*
 * The API seam for tests: the real request handler, called in-process, against a throwaway database of its own.
 * API tests send it GraphQL with queryAsync(); the phone app's screen tests give fetch to their store instead.
 * Sign-in emails go to an outbox the tests read.
 */
import { randomBytes } from 'node:crypto';
import { createThrowawayDatabaseAsync } from '@dahlia/db/testing';
import {
	createOutbox,
	createRequestHandler,
	graphqlPath,
	type Email,
	type EmailSender,
} from './index.ts';

export type TestApi = {
	/*
	 * Sends one GraphQL operation and returns the response body, as { data, errors }. Headers go with it, such as
	 * the phone app's Authorization header.
	 */
	queryAsync: (
		operation: string,
		variables?: Record<string, unknown>,
		options?: { headers?: Record<string, string> },
	) => Promise<unknown>;
	// A fetch that the handler answers in-process, for a client that would otherwise call the network.
	fetch: typeof fetch;
	// The one email that can sign in.
	growerEmail: string;
	// Returns every email the API has sent, oldest first, once the sending that requests started has finished.
	readOutboxAsync: () => Promise<Email[]>;
	// Empties the outbox, once the sending that requests started has finished.
	clearOutboxAsync: () => Promise<void>;
	/*
	 * Restarts the API with a new session key, on the same database, as changing AUTH_SECRET on a deployment does.
	 */
	changeAuthSecret: () => void;
	// Deletes the test database.
	stopAsync: () => Promise<void>;
};

// The address a client in a test gives as the API's, which is also the web app's: sign-in links point here.
export const testApiUrl = 'http://dahlia.test';

// The Grower's email in tests.
const testGrowerEmail = 'grower@dahlia.test';

// How many random bytes each test API's session key has. Encoded, they make 44 characters, over Better Auth's minimum of 32.
const authSecretByteCount = 32;

/*
 * Starts the API in-process on a new throwaway database. Call stopAsync() when the tests are done with it. It runs as
 * in local development unless isProduction says otherwise. Emails go to the outbox, unless sendEmailAsync is given
 * instead.
 */
export const startTestApiAsync = async ({
	isProduction = false,
	sendEmailAsync,
}: { isProduction?: boolean; sendEmailAsync?: EmailSender } = {}): Promise<TestApi> => {
	const { db, dropAsync } = await createThrowawayDatabaseAsync();
	const outbox = createOutbox();
	// The work the API carries on with after answering, such as sending a sign-in email, while it is unfinished.
	const backgroundTasks = new Set<Promise<unknown>>();
	const finishBackgroundTasksAsync = async () => {
		await Promise.all(backgroundTasks);
	};
	// Returns a request handler on the test database, with a session key of its own.
	const createHandlerWithNewSecret = () => {
		const authSecret = randomBytes(authSecretByteCount).toString('base64');
		return createRequestHandler({
			db,
			growerEmail: testGrowerEmail,
			authSecret,
			sendEmailAsync: sendEmailAsync ?? outbox.sendAsync,
			webUrl: testApiUrl,
			runAfterResponse: (task) => {
				backgroundTasks.add(task);
				void task.finally(() => backgroundTasks.delete(task));
			},
			isProduction,
		});
	};
	let handleRequestAsync = createHandlerWithNewSecret();

	/*
	 * Passes the handler the request's plain parts, not the Request itself. Under Jest, Expo replaces Request and
	 * its body streams with polyfills that the handler's own stream classes refuse, so the handler builds the
	 * request from these parts with its own classes. There is no network to cancel, so the abort signal is dropped.
	 * Redirects come back as they are, as a browser's fetch with redirect: 'manual' would show them.
	 */
	const fetchFromApiAsync: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
		return handleRequestAsync(request.url, {
			method: request.method,
			headers: [...request.headers],
			body: hasBody ? await request.text() : undefined,
		});
	};

	const queryAsync: TestApi['queryAsync'] = async (operation, variables, options) => {
		const response = await fetchFromApiAsync(new URL(graphqlPath, testApiUrl), {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...options?.headers },
			body: JSON.stringify({ query: operation, variables }),
		});
		return response.json();
	};

	return {
		queryAsync,
		fetch: fetchFromApiAsync,
		growerEmail: testGrowerEmail,
		readOutboxAsync: async () => {
			await finishBackgroundTasksAsync();
			return [...outbox.emails];
		},
		clearOutboxAsync: async () => {
			await finishBackgroundTasksAsync();
			outbox.emails.length = 0;
		},
		changeAuthSecret: () => {
			handleRequestAsync = createHandlerWithNewSecret();
		},
		stopAsync: dropAsync,
	};
};
