import type { Database } from '@dahlia/db';
import type { SignIn, Viewer } from './signIn/signIn.ts';

// What every resolver can reach while answering one request.
export type Context = {
	db: Database;
	signIn: SignIn;
	// Who sent the request, from its session.
	viewer: Viewer;
	// The request's headers, which carry its session to sign out of.
	requestHeaders: Headers;
	// The address the request came from, for rate limiting.
	ipAddress: string;
	// Set-Cookie lines for the response, such as a browser's session cookie after sign-out.
	setCookies: string[];
};
