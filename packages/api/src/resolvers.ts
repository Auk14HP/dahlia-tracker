import type { Resolvers } from './generated/resolverTypes.ts';
import type { SignInRequestVerdict } from './signIn/rateLimit.ts';

const signedOutViewer = { isSignedIn: false, isGrower: false };

// What a refused sign-in request tells whoever asked, for each limit it can go past.
const refusalMessages: Record<Exclude<SignInRequestVerdict, 'allowed'>, string> = {
	tooManyRecently: 'Too many sign-in requests. Wait 15 minutes, then try again.',
	tooManyToday: 'Too many sign-in requests today. Try again tomorrow.',
};

export const resolvers: Resolvers = {
	Query: {
		viewer: (_parent, _args, { viewer }) => viewer,
	},
	Mutation: {
		requestSignIn: async (_parent, { email }, { signIn, ipAddress }) => {
			const verdict = await signIn.requestSignInAsync({ email, ipAddress });
			return verdict === 'allowed'
				? {
						__typename: 'SignInEmailSent',
						message:
							'Check your inbox for a sign-in email. If none arrives in a few minutes, check the email you typed and try again.',
					}
				: { __typename: 'SignInRequestRefused', message: refusalMessages[verdict] };
		},
		signInWithCode: async (_parent, { email, code }, { signIn }) => {
			const sessionToken = await signIn.signInWithCodeAsync({ email, code });
			return sessionToken
				? {
						__typename: 'SignedIn',
						sessionToken,
					}
				: {
						__typename: 'SignInCodeRefused',
						message:
							'That code is wrong, used, or expired. Check it, or ask for a new one.',
					};
		},
		signOut: async (_parent, _args, { signIn, requestHeaders, setCookies }) => {
			const clearedCookies = await signIn.signOutAsync(requestHeaders);
			setCookies.push(...clearedCookies);
			return signedOutViewer;
		},
	},
};
