import { useState } from 'react';
import {
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
} from 'react-native';
import { useRequestSignInMutation, useSignInWithCodeMutation } from '../api/generated';

/*
 * The Grower's sign-in: they type their email and get an email with a 6-digit code, then type the code. Each step's
 * answer shows under its field. The iPhone's number pad has no return key and covers the lower half of the screen, so
 * the screen moves up above the keyboard. With the keyboard open, one tap on "Email me a code" or "Sign in" presses
 * it, where React Native would otherwise spend that tap on closing the keyboard. A downward swipe closes the keyboard.
 */
export const SignInScreen = () => {
	const [email, setEmail] = useState('');
	const [code, setCode] = useState('');
	const [requestSignIn, requestState] = useRequestSignInMutation();
	const [signInWithCode, signInState] = useSignInWithCodeMutation();

	const requestAnswer = requestState.data?.requestSignIn;
	const isCodeAsked = requestAnswer?.__typename === 'SignInEmailSent';
	const signInAnswer = signInState.data?.signInWithCode;
	const codeRefusal =
		signInAnswer?.__typename === 'SignInCodeRefused' ? signInAnswer.message : undefined;

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}
		>
			<ScrollView
				contentContainerStyle={styles.content}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
			>
				<Text style={styles.label}>Email</Text>
				<TextInput
					style={styles.field}
					accessibilityLabel="Email"
					value={email}
					onChangeText={setEmail}
					keyboardType="email-address"
					autoCapitalize="none"
					autoComplete="email"
					autoCorrect={false}
				/>
				<Pressable
					style={styles.button}
					accessibilityRole="button"
					onPress={() => requestSignIn({ email })}
					disabled={requestState.isLoading}
				>
					<Text style={styles.buttonText}>Email me a code</Text>
				</Pressable>
				{requestAnswer && <Text style={styles.answer}>{requestAnswer.message}</Text>}
				{requestState.error && (
					<Text style={styles.answer}>Can’t reach the Dahlia server</Text>
				)}

				{isCodeAsked && (
					<>
						<Text style={styles.label}>Code</Text>
						<TextInput
							style={styles.field}
							accessibilityLabel="Code"
							value={code}
							onChangeText={setCode}
							keyboardType="number-pad"
							autoComplete="one-time-code"
							textContentType="oneTimeCode"
							maxLength={6}
						/>
						<Pressable
							style={styles.button}
							accessibilityRole="button"
							onPress={() => signInWithCode({ email, code })}
							disabled={signInState.isLoading}
						>
							<Text style={styles.buttonText}>Sign in</Text>
						</Pressable>
						{codeRefusal && <Text style={styles.answer}>{codeRefusal}</Text>}
						{signInState.error && (
							<Text style={styles.answer}>Can’t reach the Dahlia server</Text>
						)}
					</>
				)}
			</ScrollView>
		</KeyboardAvoidingView>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
	},
	content: {
		flexGrow: 1,
		justifyContent: 'center',
		padding: 24,
		gap: 12,
	},
	label: {
		fontSize: 18,
	},
	field: {
		fontSize: 24,
		borderWidth: 1,
		borderColor: '#999',
		borderRadius: 8,
		padding: 12,
	},
	button: {
		backgroundColor: '#7a1f5c',
		borderRadius: 8,
		padding: 16,
		alignItems: 'center',
	},
	buttonText: {
		color: '#fff',
		fontSize: 20,
	},
	answer: {
		fontSize: 16,
	},
});
