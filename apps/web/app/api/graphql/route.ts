// Mounts the API package's GraphQL endpoint at /api/graphql (ADR-0003).
import { findApiHandler } from '../../../lib/apiHandler';

const handleGraphqlRequestAsync = async (request: Request) => {
	const handleRequestAsync = findApiHandler();
	return handleRequestAsync(request);
};

export {
	handleGraphqlRequestAsync as GET,
	handleGraphqlRequestAsync as POST,
	handleGraphqlRequestAsync as OPTIONS,
};
