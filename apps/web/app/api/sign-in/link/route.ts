/*
 * Mounts the route that the sign-in link's page posts its code to, which signs the browser in (@dahlia/api's
 * signInFromLinkPath). Next.js takes the route's path, /api/sign-in/link, from this file's folders, and the method
 * it answers from the name it exports. Only a POST signs in: Next.js refuses any other method.
 */
import { findApiHandler } from '../../../../lib/apiHandler';

const handleSignInFromLinkAsync = async (request: Request) => {
	const handleRequestAsync = findApiHandler();
	return handleRequestAsync(request);
};

export { handleSignInFromLinkAsync as POST };
