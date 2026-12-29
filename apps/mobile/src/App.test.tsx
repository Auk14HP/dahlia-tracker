import { startTestApiAsync, testApiUrl, type TestApi } from '@dahlia/api/testing';
import { render, screen, userEvent } from '@testing-library/react-native';
import { baseApi } from './api/baseApi';
import { App } from './App';
import type { SessionTokenStorage } from './session/sessionTokenStorage';
import { createStore, type Store } from './store';

let api: TestApi;
let store: Store | undefined;

beforeAll(async () => {
	api = await startTestApiAsync();
});

/*
 * RTK Query keeps a screen's data for a minute after the screen goes, on a timer that would outlive the test.
 * Resetting the API's state clears those timers.
 */
afterEach(() => {
	store?.dispatch(baseApi.util.resetApiState());
	store = undefined;
});

/*
 * Stops the API. If beforeAll couldn't start it, such as when Postgres isn't running, there is nothing to stop, and
 * the test run reports beforeAll's error.
 */
afterAll(async () => {
	await api?.stopAsync();
});

/*
 * Returns storage for the session token that stands in for the iPhone keychain. It lives as long as the test, so
 * the app can be restarted with the same one.
 */
const createSessionTokenStorage = (): SessionTokenStorage => {
	let sessionToken: string | null = null;
	return {
		readAsync: async () => sessionToken,
		saveAsync: async (token) => {
			sessionToken = token;
		},
		clearAsync: async () => {
			sessionToken = null;
		},
	};
};

/*
 * Starts the whole app with the real store, its requests answered by the in-process API, keeping its session
 * token in the given storage.
 */
const showAppAsync = async (sessionTokenStorage = createSessionTokenStorage()) => {
	store = createStore({ apiUrl: testApiUrl, fetch: api.fetch, sessionTokenStorage });
	return render(<App store={store} />);
};

// Returns the 6-digit code from the newest email in the outbox.
const readSignInCodeAsync = async () => {
	const outboxEmails = await api.readOutboxAsync();
	const signInEmail = outboxEmails.at(-1);
	const [code] = signInEmail?.text.match(/\b\d{6}\b/) ?? [];
	if (!code) {
		throw new Error('The Grower got no sign-in code.');
	}
	return code;
};

// Types the Grower's email on the sign-in screen, asks for a code, and waits for the Code field to show.
const askForSignInCodeAsync = async (user: ReturnType<typeof userEvent.setup>) => {
	await user.type(await screen.findByLabelText('Email'), api.growerEmail);
	await user.press(screen.getByRole('button', { name: 'Email me a code' }));
	// The Code field shows once the API has answered, so the email is on its way by then.
	await screen.findByLabelText('Code');
};

// Signs in as the Grower: types their email, then the code from the email they get.
const signInAsync = async (user: ReturnType<typeof userEvent.setup>) => {
	await askForSignInCodeAsync(user);
	const code = await readSignInCodeAsync();
	await user.type(screen.getByLabelText('Code'), code);
	await user.press(screen.getByRole('button', { name: 'Sign in' }));
};

describe('signing in', () => {
	test('starts at the sign-in screen', async () => {
		await showAppAsync();

		expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
	});

	test('with the code from the email lands the Grower signed in', async () => {
		const user = userEvent.setup();
		await showAppAsync();

		await signInAsync(user);

		expect(await screen.findByText('Signed in as the Grower')).toBeOnTheScreen();
	});

	test('keeps the Grower signed in after the app restarts', async () => {
		const user = userEvent.setup();
		const sessionTokenStorage = createSessionTokenStorage();
		const firstRun = await showAppAsync(sessionTokenStorage);
		await signInAsync(user);
		await screen.findByText('Signed in as the Grower');
		await firstRun.unmount();
		store?.dispatch(baseApi.util.resetApiState());

		await showAppAsync(sessionTokenStorage);

		expect(await screen.findByText('Signed in as the Grower')).toBeOnTheScreen();
	});

	test('with a wrong code says so beside the code field', async () => {
		const user = userEvent.setup();
		await showAppAsync();
		await askForSignInCodeAsync(user);
		const code = await readSignInCodeAsync();
		const wrongCode = code === '000000' ? '111111' : '000000';

		await user.type(screen.getByLabelText('Code'), wrongCode);
		await user.press(screen.getByRole('button', { name: 'Sign in' }));

		expect(
			await screen.findByText(
				'That code is wrong, used, or expired. Check it, or ask for a new one.',
			),
		).toBeOnTheScreen();
	});
});

describe('signing out', () => {
	test('returns the Grower to the sign-in screen', async () => {
		const user = userEvent.setup();
		await showAppAsync();
		await signInAsync(user);

		await user.press(await screen.findByRole('button', { name: 'Sign out' }));

		expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
	});
});
