import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from './theme';

// A full-height white screen, with its contents stacked in the centre and a gap between them.
export const Screen = ({ children }: { children: ReactNode }) => (
	<View style={styles.screen}>{children}</View>
);

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: colors.white,
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing.large,
	},
});
