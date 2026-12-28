import * as SecureStore from 'expo-secure-store';

// Where the app keeps the Grower's session token between runs.
export type SessionTokenStorage = {
	// Returns the saved token, or null when the Grower hasn't signed in on this phone.
	readAsync: () => Promise<string | null>;
	saveAsync: (sessionToken: string) => Promise<void>;
	clearAsync: () => Promise<void>;
};

// The keychain entry's name.
const sessionTokenKey = 'sessionToken';

/*
 * Returns storage in the iPhone keychain (Expo SecureStore), which keeps the token encrypted and survives app
 * restarts. The token is also kept in memory, so most requests needn't read the keychain.
 */
export const createKeychainSessionTokenStorage = (): SessionTokenStorage => {
	let cachedToken: string | null | undefined;
	return {
		readAsync: async () => {
			cachedToken ??= await SecureStore.getItemAsync(sessionTokenKey);
			return cachedToken;
		},
		saveAsync: async (sessionToken) => {
			await SecureStore.setItemAsync(sessionTokenKey, sessionToken);
			cachedToken = sessionToken;
		},
		clearAsync: async () => {
			await SecureStore.deleteItemAsync(sessionTokenKey);
			cachedToken = null;
		},
	};
};
