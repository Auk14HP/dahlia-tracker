import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { graphqlPath } from './index.ts';
import { startTestApiAsync, testApiUrl, type TestApi } from './testing.ts';

let developmentApi: TestApi;
let productionApi: TestApi;

beforeAll(async () => {
	developmentApi = await startTestApiAsync();
	productionApi = await startTestApiAsync({ isProduction: true });
});

/*
 * Stops the APIs. If beforeAll couldn't start them, such as when Postgres isn't running, there is nothing to stop, and
 * the test run reports beforeAll's error.
 */
afterAll(async () => {
	await developmentApi?.stopAsync();
	await productionApi?.stopAsync();
});

// Opens the GraphQL endpoint as a browser does, from its address bar, and returns the page.
const openInBrowserAsync = async (api: TestApi) => {
	const endpointUrl = new URL(graphqlPath, testApiUrl);
	const response = await api.fetch(endpointUrl, { headers: { accept: 'text/html' } });
	return response.text();
};

// An introspection query: it asks for the names of the schema's types.
const introspectionQuery = '{ __schema { types { name } } }';

describe('in local development, the GraphQL endpoint', () => {
	test('shows a browser the GraphiQL editor', async () => {
		const page = await openInBrowserAsync(developmentApi);

		expect(page).toContain('GraphiQL');
	});

	test('answers introspection queries', async () => {
		const result = await developmentApi.queryAsync(introspectionQuery);

		expect(result).toEqual({
			data: { __schema: { types: expect.arrayContaining([{ name: 'Viewer' }]) } },
		});
	});
});

describe('in production, the GraphQL endpoint', () => {
	test('shows a browser no GraphiQL editor', async () => {
		const page = await openInBrowserAsync(productionApi);

		expect(page).not.toContain('GraphiQL');
	});

	test('refuses introspection queries', async () => {
		const result = await productionApi.queryAsync(introspectionQuery);

		// One error for each field that asks about the schema: here __schema and its types.
		expect(result).toEqual({
			errors: [
				expect.objectContaining({ message: expect.stringContaining('"__schema"') }),
				expect.objectContaining({ message: expect.stringContaining('"types"') }),
			],
		});
	});
});
