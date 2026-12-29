import { graphqlPath } from '@dahlia/api';
import { headers } from 'next/headers';
import Link from 'next/link';
import { findApiHandler } from '../lib/apiHandler';

// The address the handler is given for a request this server makes to itself. The handler reads only the path.
const ownApiUrl = `http://localhost${graphqlPath}`;

// Returns whether the browser asking for the page is signed in as the Grower, by asking the API with its cookies.
const isGrowerSignedInAsync = async () => {
	const requestHeaders = await headers();
	const handleRequestAsync = findApiHandler();
	const response = await handleRequestAsync(ownApiUrl, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie: requestHeaders.get('cookie') ?? '' },
		body: JSON.stringify({ query: '{ viewer { isGrower } }' }),
	});
	const body = (await response.json()) as { data?: { viewer: { isGrower: boolean } } };
	return body.data?.viewer.isGrower ?? false;
};

const HomePage = async () => {
	const isGrower = await isGrowerSignedInAsync();
	return (
		<main>
			<h1>Dahlia Tracker</h1>
			{isGrower ? <p>Signed in as the Grower.</p> : <Link href="/sign-in">Sign in</Link>}
		</main>
	);
};

export default HomePage;
