import { useSignOutMutation } from '../api/generated';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { StatusText } from '../ui/StatusText';

// What the signed-in Grower sees first, for now only that they are signed in and a way to sign out.
export const HomeScreen = () => {
	const [signOut, signOutState] = useSignOutMutation();
	return (
		<Screen>
			<StatusText>Signed in as the Grower</StatusText>
			<Button
				label="Sign out"
				variant="outlined"
				onPress={() => signOut()}
				disabled={signOutState.isLoading}
			/>
		</Screen>
	);
};
