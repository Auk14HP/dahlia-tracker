import { NoSchemaIntrospectionCustomRule } from 'graphql';
import { createSchema, createYoga, type Plugin } from 'graphql-yoga';
import type { Context } from './context.ts';
import { requireGrowerExcept } from './requireGrower.ts';
import { resolvers } from './resolvers.ts';
import {
	createSignIn,
	signInFromLinkPath,
	signInLinkPagePath,
	type SignInSettings,
} from './signIn/signIn.ts';
import { typeDefs } from './typeDefs.ts';

export {
	createConsoleSender,
	createOutbox,
	createResendSender,
	type Email,
	type EmailSender,
	type Outbox,
} from './signIn/email.ts';

/*
 * Answers one HTTP request, as a fetch-style server does: the web app mounts it as a route, and tests call it
 * directly. It takes a Request, or a URL and the request's parts as fetch does.
 */
export type RequestHandler = (input: Request | string, init?: RequestInit) => Promise<Response>;

// The path both apps send GraphQL requests to.
export const graphqlPath = '/api/graphql';

/*
 * The paths of the page a sign-in link opens, which the web app serves, and of the route its Sign in button posts
 * the code to, which the web app routes to the handler.
 */
export { signInFromLinkPath, signInLinkPagePath };

export type ApiSettings = SignInSettings & {
	/*
	 * Whether this is a deployment rather than local development. A deployment hides its schema: a browser opening
	 * the GraphQL endpoint gets no GraphiQL editor, and introspection queries are refused.
	 */
	isProduction: boolean;
};

// The queries and mutations that anyone may send. Every other one needs the signed-in Grower (requireGrower.ts).
const publicFieldNames = ['viewer', 'requestSignIn', 'signInWithCode'];

// A Yoga plugin that refuses introspection queries, which ask for the schema itself.
const introspectionRefusalPlugin: Plugin = {
	onValidate: ({ addValidationRule }) => {
		addValidationRule(NoSchemaIntrospectionCustomRule);
	},
};

/*
 * Returns the address the request came from. On Vercel the first X-Forwarded-For entry is the visitor's, set by
 * Vercel itself. Without one, such as in tests, every request shares one stand-in address.
 */
const findIpAddress = (headers: Headers) => {
	const [firstAddress] = (headers.get('x-forwarded-for') ?? '').split(',');
	return firstAddress.trim() || 'unknown';
};

// Returns the request's URL, whether it came as a Request or as a URL.
const readRequestUrl = (input: Request | string) =>
	new URL(typeof input === 'string' ? input : input.url);

// Returns the request's method, such as POST, whether it came as a Request or as a URL and its parts.
const readRequestMethod = (input: Request | string, init?: RequestInit) =>
	(typeof input === 'string' ? (init?.method ?? 'GET') : input.method).toUpperCase();

// Returns the request's body as text, whether it came as a Request or as a URL and its parts.
const readRequestBody = async (input: Request | string, init?: RequestInit) =>
	typeof input === 'string' ? String(init?.body ?? '') : input.text();

// Returns the API's request handler, reading and writing the given database.
export const createRequestHandler = (settings: ApiSettings): RequestHandler => {
	const { db, webUrl, isProduction } = settings;
	const signIn = createSignIn(settings);

	const schema = createSchema<Context>({ typeDefs, resolvers });
	requireGrowerExcept(schema, publicFieldNames);

	// The Set-Cookie lines each GraphQL request's response carries, such as a session cookie's new expiry.
	const setCookiesByRequest = new WeakMap<Request, string[]>();
	// A Yoga plugin that adds each request's Set-Cookie lines to its response.
	const responseCookiePlugin: Plugin = {
		onResponse: ({ request, response }) => {
			for (const setCookie of setCookiesByRequest.get(request) ?? []) {
				response.headers.append('set-cookie', setCookie);
			}
		},
	};

	const yoga = createYoga<object, Context>({
		schema,
		graphqlEndpoint: graphqlPath,
		graphiql: !isProduction,
		plugins: isProduction
			? [responseCookiePlugin, introspectionRefusalPlugin]
			: [responseCookiePlugin],
		context: async ({ request }) => {
			const { viewer, setCookies } = await signIn.findViewer(request.headers);
			setCookiesByRequest.set(request, setCookies);
			return {
				db,
				signIn,
				viewer,
				requestHeaders: request.headers,
				ipAddress: findIpAddress(request.headers),
				setCookies,
			};
		},
		// Only warnings and errors: Vercel already logs every request, and tests would print one line per request.
		logging: 'warn',
	});

	/*
	 * Signs in the browser whose sign-in link's page posted the code, as a form, and sends it to the home page, or,
	 * when the code is wrong, used or expired, to the sign-in page, which says so. Only a POST signs in, so opening
	 * the route's address, as a link checker might, uses nothing up.
	 */
	const handleSignInFromLink = async (input: Request | string, init?: RequestInit) => {
		if (readRequestMethod(input, init) !== 'POST') {
			const methodNotAllowedStatus = 405;
			return new Response(null, {
				status: methodNotAllowedStatus,
				headers: { allow: 'POST' },
			});
		}
		const formBody = await readRequestBody(input, init);
		const code = new URLSearchParams(formBody).get('code') ?? '';
		const setCookies = await signIn.signInWithLink(code);
		const destination = setCookies
			? new URL('/', webUrl)
			: new URL('/sign-in?link=expired', webUrl);
		const headers = new Headers({ location: destination.toString() });
		for (const setCookie of setCookies ?? []) {
			headers.append('set-cookie', setCookie);
		}
		const seeOtherStatus = 303;
		return new Response(null, { status: seeOtherStatus, headers });
	};

	return async (input, init) => {
		const url = readRequestUrl(input);
		if (url.pathname === signInFromLinkPath) {
			return handleSignInFromLink(input, init);
		}
		return typeof input === 'string' ? yoga.fetch(input, init ?? {}) : yoga.fetch(input);
	};
};
