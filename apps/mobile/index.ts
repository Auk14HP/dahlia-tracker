import { registerRootComponent } from 'expo';
import { createElement } from 'react';
import { findApiUrl } from './src/apiUrl';
import { App } from './src/App';
import { createKeychainSessionTokenStorage } from './src/session/sessionTokenStorage';
import { createStore } from './src/store';

const store = createStore({
	apiUrl: findApiUrl(),
	fetch: (input, init) => fetch(input, init),
	sessionTokenStorage: createKeychainSessionTokenStorage(),
});

// Registers the app with React Native, in Expo Go or a native build alike.
registerRootComponent(() => createElement(App, { store }));
