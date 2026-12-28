/*
 * The generated endpoints (generated.ts), with what signing in and out does besides asking the API: keeping or
 * forgetting the session token, and asking again who is signed in. The store loads this file, so the screens'
 * generated hooks behave this way.
 */
import type { ApiSettings } from './baseApi';
import { api as generatedApi } from './generated';

export const api = generatedApi.enhanceEndpoints({
	endpoints: {
		Viewer: { providesTags: ['Viewer'] },
		SignInWithCode: {
			// Keeps the new session's token, then asks again who is signed in, now with the token.
			onQueryStarted: async (_variables, { dispatch, extra, queryFulfilled }) => {
				const { data } = await queryFulfilled;
				const result = data.signInWithCode;
				if (result.__typename !== 'SignedIn') {
					return;
				}
				const { sessionTokenStorage } = extra as ApiSettings;
				await sessionTokenStorage.saveAsync(result.sessionToken);
				dispatch(generatedApi.util.invalidateTags(['Viewer']));
			},
		},
		SignOut: {
			/*
			 * Forgets the session token, then asks again who is signed in. It forgets the token even when the API
			 * refused, such as for a session that had already expired, so the phone always ends up signed out.
			 */
			onQueryStarted: async (_variables, { dispatch, extra, queryFulfilled }) => {
				const { sessionTokenStorage } = extra as ApiSettings;
				try {
					await queryFulfilled;
				} catch {
					// The API refused or couldn't be reached: the phone signs out all the same.
				}
				await sessionTokenStorage.clearAsync();
				dispatch(generatedApi.util.invalidateTags(['Viewer']));
			},
		},
	},
});
