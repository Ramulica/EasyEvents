import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

export async function copyText(value: string) {
  await Clipboard.setStringAsync(value);
}

export async function shareInvite(message: string) {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return 'shared' as const;
    } catch {
      // User cancelled or the browser blocked share — copy instead.
    }
  } else {
    try {
      await Share.share({ message });
      return 'shared' as const;
    } catch {
      // Fall through to copy.
    }
  }
  await copyText(message);
  return 'copied' as const;
}
