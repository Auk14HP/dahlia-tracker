import type { Resolvers } from './generated/resolverTypes.ts';

const signedOutViewer = { isSignedIn: false, isGrower: false };

export const resolvers: Resolvers = {
	Query: {
		viewer: (_parent, _args, { viewer }) => viewer,
	},
	Mutation: {
		requestSignIn: async (_parent, { email }, { signIn, ipAddress }) => {
			const isAllowed = await signIn.requestSignIn({ email, ipAddress });
			return isAllowed
				? {
						__typename: 'SignInEmailSent',
						message: 'Check your inbox for a sign-in email.',
					}
				: {
						__typename: 'SignInRequestRefused',
						message: 'Too many sign-in requests. Wait 15 minutes, then try again.',
					};
		},
		signInWithCode: async (_parent, { email, code }, { signIn }) => {
			const sessionToken = await signIn.signInWithCode({ email, code });
			return sessionToken
				? {
						__typename: 'SignedIn',
						sessionToken,
						viewer: { isSignedIn: true, isGrower: true },
					}
				: {
						__typename: 'SignInCodeRefused',
						message:
							'That code is wrong, used, or expired. Check it, or ask for a new one.',
					};
		},
		signOut: async (_parent, _args, { signIn, requestHeaders, setCookies }) => {
			const clearedCookies = await signIn.signOut(requestHeaders);
			setCookies.push(...clearedCookies);
			return signedOutViewer;
		},
	},
};
