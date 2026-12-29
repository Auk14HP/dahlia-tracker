import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { textSizes } from './theme';

// The large line of text that says how things stand, such as "Loading…" or "Signed in as the Grower".
export const StatusText = ({ children }: { children: ReactNode }) => (
	<Text style={styles.status}>{children}</Text>
);

const styles = StyleSheet.create({
	status: {
		fontSize: textSizes.large,
	},
});
