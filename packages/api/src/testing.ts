/*
 * The API seam for tests: the real request handler, called in-process, against a throwaway database of its own.
 * API tests send it GraphQL with query(); the phone app's screen tests give fetch to their store instead. Sign-in
 * emails go to an outbox the tests read.
 */
import { randomBytes } from 'node:crypto';
import { createThrowawayDatabase } from '@dahlia/db/testing';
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
	query: (
		operation: string,
		variables?: Record<string, unknown>,
		options?: { headers?: Record<string, string> },
	) => Promise<unknown>;
	// A fetch that the handler answers in-process, for a client that would otherwise call the network.
	fetch: typeof fetch;
	// The one email that can sign in.
	growerEmail: string;
	// Returns every email the API has sent, oldest first, once the sending that requests started has finished.
	readOutbox: () => Promise<Email[]>;
	// Empties the outbox, once the sending that requests started has finished.
	clearOutbox: () => Promise<void>;
	/*
	 * Restarts the API with a new session key, on the same database, as changing AUTH_SECRET on a deployment does.
	 */
	changeAuthSecret: () => void;
	// Deletes the test database.
	stop: () => Promise<void>;
};

// The address a client in a test gives as the API's, which is also the web app's: sign-in links point here.
export const testApiUrl = 'http://dahlia.test';

// The Grower's email in tests.
const testGrowerEmail = 'grower@dahlia.test';

// How many random bytes each test API's session key has. Encoded, they make 44 characters, over Better Auth's minimum of 32.
const authSecretByteCount = 32;

/*
 * Starts the API in-process on a new throwaway database. Call stop() when the tests are done with it. It runs as in
 * local development unless isProduction says otherwise. Emails go to the outbox, unless sendEmail is given instead.
 */
export const startTestApi = async ({
	isProduction = false,
	sendEmail,
}: { isProduction?: boolean; sendEmail?: EmailSender } = {}): Promise<TestApi> => {
	const { db, drop } = await createThrowawayDatabase();
	const outbox = createOutbox();
	// The work the API carries on with after answering, such as sending a sign-in email, while it is unfinished.
	const backgroundTasks = new Set<Promise<unknown>>();
	const finishBackgroundTasks = async () => {
		await Promise.all(backgroundTasks);
	};
	// Returns a request handler on the test database, with a session key of its own.
	const createHandlerWithNewSecret = () => {
		const authSecret = randomBytes(authSecretByteCount).toString('base64');
		return createRequestHandler({
			db,
			growerEmail: testGrowerEmail,
			authSecret,
			sendEmail: sendEmail ?? outbox.send,
			webUrl: testApiUrl,
			runAfterResponse: (task) => {
				backgroundTasks.add(task);
				void task.finally(() => backgroundTasks.delete(task));
			},
			isProduction,
		});
	};
	let handleRequest = createHandlerWithNewSecret();

	/*
	 * Passes the handler the request's plain parts, not the Request itself. Under Jest, Expo replaces Request and
	 * its body streams with polyfills that the handler's own stream classes refuse, so the handler builds the
	 * request from these parts with its own classes. There is no network to cancel, so the abort signal is dropped.
	 * Redirects come back as they are, as a browser's fetch with redirect: 'manual' would show them.
	 */
	const fetchFromApi: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
		return handleRequest(request.url, {
			method: request.method,
			headers: [...request.headers],
			body: hasBody ? await request.text() : undefined,
		});
	};

	const query: TestApi['query'] = async (operation, variables, options) => {
		const response = await fetchFromApi(new URL(graphqlPath, testApiUrl), {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...options?.headers },
			body: JSON.stringify({ query: operation, variables }),
		});
		return response.json();
	};

	return {
		query,
		fetch: fetchFromApi,
		growerEmail: testGrowerEmail,
		readOutbox: async () => {
			await finishBackgroundTasks();
			return [...outbox.emails];
		},
		clearOutbox: async () => {
			await finishBackgroundTasks();
			outbox.emails.length = 0;
		},
		changeAuthSecret: () => {
			handleRequest = createHandlerWithNewSecret();
		},
		stop: drop,
	};
};
