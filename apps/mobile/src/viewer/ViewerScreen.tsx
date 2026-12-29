import { useViewerQuery } from '../api/generated';
import { HomeScreen } from '../home/HomeScreen';
import { SignInScreen } from '../signIn/SignInScreen';
import { Screen } from '../ui/Screen';
import { StatusText } from '../ui/StatusText';

// Asks the API who is signed in, then shows the Grower's home screen, or the sign-in screen to anyone else.
export const ViewerScreen = () => {
	const { data, error, isLoading } = useViewerQuery();
	if (data) {
		return data.viewer.isGrower ? <HomeScreen /> : <SignInScreen />;
	}
	return (
		<Screen>
			<StatusText>
				{isLoading && 'Loading…'}
				{error && 'Can’t reach the Dahlia server'}
			</StatusText>
		</Screen>
	);
};
