/*
 * Mounts the route that the sign-in link's page posts its code to, which signs the browser in (@dahlia/api's
 * signInFromLinkPath). Only a POST signs in: Next.js refuses any other method.
 */
import { findApiHandler } from '../../../../lib/apiHandler';

const handleSignInFromLink = async (request: Request) => {
	const handleRequest = findApiHandler();
	return handleRequest(request);
};

export { handleSignInFromLink as POST };
