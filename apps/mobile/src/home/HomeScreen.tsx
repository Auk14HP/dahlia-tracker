import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSignOutMutation } from '../api/generated';

// What the signed-in Grower sees first, for now only that they are signed in and a way to sign out.
export const HomeScreen = () => {
	const [signOut, signOutState] = useSignOutMutation();
	return (
		<View style={styles.screen}>
			<Text style={styles.status}>Signed in as the Grower</Text>
			<Pressable
				style={styles.button}
				accessibilityRole="button"
				onPress={() => signOut()}
				disabled={signOutState.isLoading}
			>
				<Text style={styles.buttonText}>Sign out</Text>
			</Pressable>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 24,
	},
	status: {
		fontSize: 24,
	},
	button: {
		borderWidth: 1,
		borderColor: '#7a1f5c',
		borderRadius: 8,
		paddingVertical: 16,
		paddingHorizontal: 32,
	},
	buttonText: {
		color: '#7a1f5c',
		fontSize: 20,
	},
});
