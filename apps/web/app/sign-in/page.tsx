import { SignInForm } from './SignInForm';

type SignInPageProps = {
	searchParams: Promise<{ link?: string }>;
};

// The Grower's sign-in page. A sign-in link that didn't work sends the browser here with ?link=expired.
const SignInPage = async ({ searchParams }: SignInPageProps) => {
	const { link } = await searchParams;
	return (
		<main>
			<h1>Sign in</h1>
			{link === 'expired' && (
				<p role="alert">
					That sign-in link has expired or was already used. Ask for a new one below.
				</p>
			)}
			<SignInForm />
		</main>
	);
};

export default SignInPage;
