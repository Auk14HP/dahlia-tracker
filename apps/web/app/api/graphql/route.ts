// Mounts the API package's GraphQL endpoint at /api/graphql (ADR-0003).
import { findApiHandler } from '../../../lib/apiHandler';

const handleGraphqlRequest = async (request: Request) => {
	const handleRequest = findApiHandler();
	return handleRequest(request);
};

export {
	handleGraphqlRequest as GET,
	handleGraphqlRequest as POST,
	handleGraphqlRequest as OPTIONS,
};
