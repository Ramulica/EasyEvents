import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useApp } from '@/contexts/AppContext';
import { useTheme } from '@/contexts/ThemeContext';
import { paramId } from '@/lib/routeParams';

export default function ManageEventRedirect() {
  const router = useRouter();
  const raw = useLocalSearchParams<{ eventId: string }>();
  const eventId = paramId(raw.eventId);
  const { colors } = useTheme();
  const { session, currentAccount, enterEventAsHost } = useApp();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!eventId || !session || session.kind !== 'member' || !currentAccount) return;
    let cancelled = false;
    (async () => {
      try {
        await enterEventAsHost(eventId);
        if (!cancelled) router.replace(`/event/${eventId}/host`);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentAccount, enterEventAsHost, eventId, router, session]);

  if (!session || session.kind !== 'member' || !currentAccount || failed) {
    return <Redirect href="/member" />;
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mist }}>
      <ActivityIndicator color={colors.ocean} size="large" />
    </View>
  );
}
