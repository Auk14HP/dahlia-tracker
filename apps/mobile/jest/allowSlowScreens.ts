import { configure } from '@testing-library/react-native';

/*
 * Gives a screen 10 seconds to show what a findBy query waits for, instead of 1. Its requests are answered by the
 * real API, which is slower while `npm run check` runs other checks at the same time. A query still returns as soon
 * as it finds its element.
 */
configure({ asyncUtilTimeout: 10_000 });
