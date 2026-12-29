/*
 * The RTK Query API every screen's data comes through. Its endpoints are generated from the .graphql files beside
 * the screens (generated.ts, by `npm run codegen`); this file sends them. Where requests go, and the fetch that
 * sends them, come from the store's settings, so tests can answer requests with the API in-process.
 */
import { createApi, type BaseQueryFn } from '@reduxjs/toolkit/query/react';
import type { SessionTokenStorage } from '../session/sessionTokenStorage';

export type ApiSettings = {
	// The web app's address, such as https://dahlia.example.com, without a trailing slash.
	apiUrl: string;
	fetch: typeof fetch;
	// Where the Grower's session token is kept. Every request sends it, once there is one.
	sessionTokenStorage: SessionTokenStorage;
};

// One GraphQL operation as generated.ts's endpoints describe it.
type GraphqlRequest = {
	document: string;
	variables?: unknown;
};

export type ApiError = {
	message: string;
};

type GraphqlResponseBody = {
	data?: unknown;
	errors?: ApiError[];
};

// Where the web app serves the API (@dahlia/api's graphqlPath).
const graphqlPath = '/api/graphql';

// Returns the error's message, or a stand-in when something other than an Error was thrown.
const describeError = (error: unknown) =>
	error instanceof Error ? error.message : 'The request failed.';

// Returns the headers for a request, with the session token in an Authorization header when the Grower is signed in.
const composeHeaders = (sessionToken: string | null): Record<string, string> =>
	sessionToken
		? { 'content-type': 'application/json', authorization: `Bearer ${sessionToken}` }
		: { 'content-type': 'application/json' };

// Sends one operation to the API and returns its data, or the first error when the network or the API failed.
const sendGraphqlRequestAsync: BaseQueryFn<GraphqlRequest, unknown, ApiError> = async (
	{ document, variables },
	{ extra, signal },
) => {
	const { apiUrl, fetch, sessionTokenStorage } = extra as ApiSettings;
	// The generated document is a String object; JSON wants the plain string inside it.
	const query = String(document);
	const requestBody = JSON.stringify({ query, variables });
	try {
		const sessionToken = await sessionTokenStorage.readAsync();
		const response = await fetch(`${apiUrl}${graphqlPath}`, {
			method: 'POST',
			headers: composeHeaders(sessionToken),
			body: requestBody,
			signal,
		});
		const body = (await response.json()) as GraphqlResponseBody;
		const [firstError] = body.errors ?? [];
		return firstError ? { error: firstError } : { data: body.data };
	} catch (error) {
		return { error: { message: describeError(error) } };
	}
};

export const baseApi = createApi({
	reducerPath: 'api',
	baseQuery: sendGraphqlRequestAsync,
	/*
	 * The names RTK Query knows cached answers by, so that a change can mark them out of date. Viewer is the API's
	 * name for whoever is making the request: the Grower once signed in, or someone not signed in. Signing in or
	 * out marks it out of date, so the app asks the API again who is signed in.
	 */
	tagTypes: ['Viewer'],
	endpoints: () => ({}),
});
