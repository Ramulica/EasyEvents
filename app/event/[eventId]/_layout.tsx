import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useApp } from '@/contexts/AppContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useEventId } from '@/lib/useEventId';

export default function EventStackLayout() {
  const eventId = useEventId();
  const { session, data } = useApp();
  const { colors } = useTheme();

  const event = data.events.find((e) => e.id === eventId);

  if (!session || session.kind !== 'guest') {
    return <Redirect href="/" />;
  }

  if (session.eventId !== eventId) {
    return <Redirect href={`/event/${session.eventId}`} />;
  }

  if (!event) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.mist,
        }}>
        <ActivityIndicator color={colors.ocean} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.mist },
      }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="activity/[activityId]" />
      <Stack.Screen name="add-activity" />
      <Stack.Screen name="add-news" />
      <Stack.Screen name="info-card" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="people" />
      <Stack.Screen name="roster" />
      <Stack.Screen name="person/[participantId]" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="manage-details" />
      <Stack.Screen name="manage-access" />
      <Stack.Screen name="contacts" />
      <Stack.Screen name="new-group" />
      <Stack.Screen name="conversation/[conversationId]" />
    </Stack>
  );
}
