import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, cornerRadius } from './theme';

type ButtonProps = {
	label: string;
	variant: 'filled' | 'outlined';
	onPress: () => void;
	disabled?: boolean;
};

/*
 * A button showing its label, either filled with purple or outlined in it. Its padding makes it large enough to tap
 * with cold, wet hands. While disabled it ignores taps and looks the same.
 */
export const Button = ({ label, variant, onPress, disabled }: ButtonProps) => (
	<Pressable
		style={[styles.button, variant === 'filled' ? styles.filled : styles.outlined]}
		accessibilityRole="button"
		onPress={onPress}
		disabled={disabled}
	>
		<Text
			style={[styles.label, variant === 'filled' ? styles.filledLabel : styles.outlinedLabel]}
		>
			{label}
		</Text>
	</Pressable>
);

const purple = '#7a1f5c';

const styles = StyleSheet.create({
	button: {
		borderRadius: cornerRadius,
		paddingVertical: 16,
		alignItems: 'center',
	},
	filled: {
		backgroundColor: purple,
		paddingHorizontal: 16,
	},
	outlined: {
		borderWidth: 1,
		borderColor: purple,
		paddingHorizontal: 32,
	},
	label: {
		fontSize: 20,
	},
	filledLabel: {
		color: colors.white,
	},
	outlinedLabel: {
		color: purple,
	},
});
