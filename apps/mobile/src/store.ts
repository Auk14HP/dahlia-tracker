import { configureStore } from '@reduxjs/toolkit';
import { api } from './api/api';
import type { ApiSettings } from './api/baseApi';

// Returns the app's Redux store, sending API requests as the settings say.
export const createStore = (settings: ApiSettings) =>
	configureStore({
		reducer: { [api.reducerPath]: api.reducer },
		middleware: (getDefaultMiddleware) => {
			const defaultMiddleware = getDefaultMiddleware({ thunk: { extraArgument: settings } });
			return defaultMiddleware.concat(api.middleware);
		},
	});

export type Store = ReturnType<typeof createStore>;
