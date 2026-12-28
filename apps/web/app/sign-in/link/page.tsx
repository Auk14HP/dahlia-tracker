import { signInFromLinkPath } from '@dahlia/api';
import Link from 'next/link';

type SignInLinkPageProps = {
	searchParams: Promise<{ code?: string }>;
};

/*
 * The page a sign-in link opens (signInLinkPagePath in packages/api/src/signIn/signIn.ts). Opening it signs nobody
 * in: the Grower presses Sign in, which posts the link's code to the API. An email scanner that opens the link to
 * check it doesn't press buttons, so it can't use up the code first.
 */
const SignInLinkPage = async ({ searchParams }: SignInLinkPageProps) => {
	const { code } = await searchParams;
	if (!code) {
		return (
			<main>
				<h1>Sign in</h1>
				<p role="alert">
					This sign-in link is missing its code.{' '}
					<Link href="/sign-in">Ask for a new one</Link>.
				</p>
			</main>
		);
	}
	return (
		<main>
			<h1>Sign in</h1>
			<form method="post" action={signInFromLinkPath}>
				<input type="hidden" name="code" value={code} />
				<button type="submit">Sign in on this computer</button>
			</form>
		</main>
	);
};

export default SignInLinkPage;
