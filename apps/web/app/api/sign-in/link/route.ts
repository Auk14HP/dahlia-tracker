// Mounts the route a sign-in link opens, which signs the browser in (@dahlia/api's signInLinkPath).
import { findApiHandler } from '../../../../lib/apiHandler';

const handleSignInLink = async (request: Request) => {
	const handleRequest = findApiHandler();
	return handleRequest(request);
};

export { handleSignInLink as GET };
