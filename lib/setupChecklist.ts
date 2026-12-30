import AsyncStorage from '@react-native-async-storage/async-storage';

const keyFor = (eventId: string) => `easyevents.setup.${eventId}`;

export type SetupFlags = {
  shared: boolean;
  dismissed: boolean;
};

export async function loadSetupFlags(eventId: string): Promise<SetupFlags> {
  const raw = await AsyncStorage.getItem(keyFor(eventId));
  if (!raw) return { shared: false, dismissed: false };
  try {
    const parsed = JSON.parse(raw) as Partial<SetupFlags>;
    return { shared: Boolean(parsed.shared), dismissed: Boolean(parsed.dismissed) };
  } catch {
    return { shared: false, dismissed: false };
  }
}

export async function saveSetupFlags(eventId: string, flags: SetupFlags) {
  await AsyncStorage.setItem(keyFor(eventId), JSON.stringify(flags));
}
