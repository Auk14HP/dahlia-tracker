import { StyleSheet, Text, View } from 'react-native';
import { useViewerQuery } from '../api/generated';
import { HomeScreen } from '../home/HomeScreen';
import { SignInScreen } from '../signIn/SignInScreen';

// Asks the API who is signed in, then shows the Grower's home screen, or the sign-in screen to anyone else.
export const ViewerScreen = () => {
	const { data, error, isLoading } = useViewerQuery();
	if (data) {
		return data.viewer.isGrower ? <HomeScreen /> : <SignInScreen />;
	}
	return (
		<View style={styles.screen}>
			<Text style={styles.status}>
				{isLoading && 'Loading…'}
				{error && 'Can’t reach the Dahlia server'}
			</Text>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
		alignItems: 'center',
		justifyContent: 'center',
	},
	status: {
		fontSize: 24,
	},
});
